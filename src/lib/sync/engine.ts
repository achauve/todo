/**
 * The sync of a device: it sends the pending mutations, in order, then asks
 * the server what changed. The screens never wait for it: they read and write
 * the local database only.
 *
 * A sync runs at launch, when the network comes back, when the application
 * comes back to the foreground, after every write, and regularly while the
 * screen is visible. Nothing runs in the background: on an iPhone, a web
 * application cannot.
 */
import { liveQuery } from "dexie";
import type { z } from "zod";

import { AUTH_ERRORS } from "@/lib/auth/protocol";
import type { LocalDb } from "@/lib/local-db/db";
import {
  DeviceLockedError,
  applyRefusal,
  readDeviceState,
  refuseIfLocked,
} from "@/lib/local-db/device";
import type { Mutation } from "@/lib/local-db/mutations";
import { ensureDeviceId, readCursor } from "@/lib/local-db/sync-meta";
import { observeSync, requestInSync } from "@/lib/monitoring/identity";
import { displayHeader } from "@/lib/pwa/display";

import { applyPullResponse, applyPushResponse } from "./apply";
import {
  PUSH_BATCH_SIZE,
  SYNC_ERRORS,
  SYNC_PATHS,
  SYNC_SCHEMA_VERSION,
  pullResponseSchema,
  pushResponseSchema,
  countRows,
  pushedMutationSchema,
} from "./protocol";

/**
 * - "synced": the server has everything, and so does this device.
 * - "syncing": a sync is running.
 * - "offline": the server cannot be reached; changes wait on the device.
 * - "outdated": this version of the application is too old to sync; changes
 *   wait until it is updated.
 * - "error": the server failed; changes wait, and the sync is tried again.
 * - "locked": nobody is signed in on this device; nothing is asked.
 */
export type SyncStatus =
  "synced" | "syncing" | "offline" | "outdated" | "error" | "locked";

export interface SyncState {
  status: SyncStatus;
  /** End of the last complete sync, on the clock of the device. */
  lastSyncedAt: string | null;
}

/** Until the first sync ends, nothing says that the device is up to date. */
export const INITIAL_SYNC_STATE: SyncState = {
  status: "syncing",
  lastSyncedAt: null,
};

export interface SyncEngineOptions {
  db: LocalDb;
  fetch?: typeof fetch;
  /** Time between two syncs while the screen is visible. */
  pollInterval?: number;
  /** Time left to a burst of writes before they are sent together. */
  writeDelay?: number;
  /** Time left to the server to answer a request. */
  requestTimeout?: number;
}

export interface SyncEngine {
  getState: () => SyncState;
  subscribe: (listener: () => void) => () => void;
  /**
   * Runs a sync and waits for it. If one is already running, another follows
   * it, so that what was written meanwhile is sent too.
   */
  sync: () => Promise<void>;
  /** Installs the triggers and runs a first sync. Returns how to stop. */
  start: () => () => void;
}

const DEFAULT_POLL_INTERVAL = 30_000;
const DEFAULT_WRITE_DELAY = 800;
/**
 * Past it, the device does as if there were no network: a phone may show one
 * where nothing gets through.
 */
const DEFAULT_REQUEST_TIMEOUT = 30_000;

/** Lock shared by the tabs of the browser: one sync at a time per device. */
const SYNC_LOCK_NAME = "todo-sync";

/** A sync that stops, with the state it leaves. The queue is left as it is. */
class SyncStop extends Error {
  constructor(
    readonly status: "offline" | "outdated" | "error",
    /** Sending fewer mutations at once may help. */
    readonly isTooMuch = false,
  ) {
    super(`Sync stopped: ${status}`);
    this.name = "SyncStop";
  }
}

/** The server refused the session. `wipe`: this device was disconnected. */
class SessionRefused extends Error {
  constructor(readonly wipe: boolean) {
    super("Sync stopped: the session was refused");
    this.name = "SessionRefused";
  }
}

/** Too large a body, or a failure or a time limit while processing it. */
const TOO_MUCH_STATUSES = [413, 500, 504];

const isVisible = () => document.visibilityState === "visible";

export function createSyncEngine({
  db,
  fetch: request = (...args) => fetch(...args),
  pollInterval = DEFAULT_POLL_INTERVAL,
  writeDelay = DEFAULT_WRITE_DELAY,
  requestTimeout = DEFAULT_REQUEST_TIMEOUT,
}: SyncEngineOptions): SyncEngine {
  let state = INITIAL_SYNC_STATE;
  const listeners = new Set<() => void>();

  function setStatus(
    status: SyncStatus,
    lastSyncedAt = state.lastSyncedAt,
  ): void {
    if (status === state.status && lastSyncedAt === state.lastSyncedAt) return;
    state = { status, lastSyncedAt };
    for (const listener of listeners) listener();
  }

  async function post<Answer>(
    path: string,
    body: object,
    schema: z.ZodType<Answer>,
    closed: AbortSignal,
  ): Promise<Answer> {
    let response: Response;
    let payload: unknown;
    const timeout = AbortSignal.timeout(requestTimeout);
    const headers = { "Content-Type": "application/json", ...displayHeader() };
    try {
      response = await requestInSync(() =>
        request(path, {
          method: "POST",
          headers,
          body: JSON.stringify({ schemaVersion: SYNC_SCHEMA_VERSION, ...body }),
          cache: "no-store",
          signal: AbortSignal.any([timeout, closed]),
        }),
      );
      const text = await response.text();
      try {
        payload = JSON.parse(text);
      } catch {
        // The page of a proxy or of the host: judged on its status below.
      }
    } catch {
      throw new SyncStop("offline", timeout.aborted);
    }
    const { error, wipe } = (payload ?? {}) as Record<string, unknown>;
    // Only the refusal of our own routes locks the device: a 401 of the
    // portal of a public network is a failure like any other.
    if (response.status === 401 && error === AUTH_ERRORS.unauthenticated) {
      throw new SessionRefused(wipe === true);
    }
    if (!response.ok) {
      throw new SyncStop(
        error === SYNC_ERRORS.clientTooOld ? "outdated" : "error",
        TOO_MUCH_STATUSES.includes(response.status),
      );
    }
    const answer = schema.safeParse(payload);
    if (!answer.success) {
      console.error("Sync: the answer of the server cannot be read", path);
      throw new SyncStop("error");
    }
    return answer.data;
  }

  // Halved when a push fails in a way that may come from its size: sent again
  // as it was, it could hold back the whole queue for ever.
  let batchSize = PUSH_BATCH_SIZE;

  /** Sends the queue, oldest first, until it is empty. Returns how many. */
  async function push(closed: AbortSignal): Promise<number> {
    let sent = 0;
    const deviceId = await db.transaction("rw", db.meta, async () => {
      await refuseIfLocked(db);
      return ensureDeviceId(db);
    });
    for (;;) {
      const batch: Mutation[] = await db.mutations
        .orderBy("seq")
        .limit(batchSize)
        .toArray();
      if (batch.length === 0) return sent;
      // Without what only the device needs (`seq`, `gestureId`).
      const mutations = batch.map((entry) => pushedMutationSchema.parse(entry));
      try {
        const response = await post(
          SYNC_PATHS.push,
          { deviceId, mutations },
          pushResponseSchema,
          closed,
        );
        for (const { status, id, reason } of response.results) {
          if (status === "rejected") {
            console.error("Sync: the server refused a change", id, reason);
          }
        }
        // A server that processes nothing would be asked for ever.
        const processed = await applyPushResponse(db, response);
        if (processed === 0) throw new SyncStop("error");
        sent += processed;
      } catch (error) {
        if (error instanceof SyncStop && error.isTooMuch) {
          batchSize = Math.max(1, Math.floor(batch.length / 2));
        }
        throw error;
      }
      batchSize = Math.min(PUSH_BATCH_SIZE, 2 * batchSize);
    }
  }

  /** Reads what changed on the server, page by page. Returns how many rows. */
  async function pull(closed: AbortSignal): Promise<number> {
    let received = 0;
    for (;;) {
      const cursor = await readCursor(db);
      const response = await post(
        SYNC_PATHS.pull,
        { cursor },
        pullResponseSchema,
        closed,
      );
      await applyPullResponse(db, response);
      received += countRows(response.rows);
      if (!response.hasMore || response.cursor <= cursor) return received;
    }
  }

  const exclusively = (work: () => Promise<void>): Promise<void> =>
    // Absent from the tests, and from pages served without HTTPS.
    navigator.locks === undefined
      ? work()
      : navigator.locks.request(SYNC_LOCK_NAME, work);

  async function runOnce(): Promise<void> {
    const device = await readDeviceState(db);
    if (device.lock !== "open") return setStatus("locked");
    if (navigator.onLine === false) return setStatus("offline");
    // A regular check with nothing to send does not make the screen blink.
    const isQuiet =
      state.status === "synced" && (await db.mutations.count()) === 0;
    if (!isQuiet) setStatus("syncing");
    // Signed out, here or in another tab: the request under way is given up.
    // Each answer renews the cookie of the session, and would give it back
    // after the sign-out took it away.
    const closed = new AbortController();
    const lock = liveQuery(() => readDeviceState(db)).subscribe({
      next: ({ lock: current }) => {
        if (current !== "open") closed.abort();
      },
      error: (error) => console.error("Sync cannot watch the lock", error),
    });
    try {
      await exclusively(async () => {
        await observeSync(async () => ({
          sent: await push(closed.signal),
          received: await pull(closed.signal),
        }));
      });
      setStatus("synced", new Date().toISOString());
    } catch (error) {
      if (error instanceof DeviceLockedError || closed.signal.aborted) {
        setStatus("locked");
      } else if (error instanceof SessionRefused) {
        // Nothing happens when the device signed in again meanwhile: the
        // refusal was for the previous session.
        const isLocked = await applyRefusal(db, device.signInId, error);
        setStatus(isLocked ? "locked" : "error");
      } else if (error instanceof SyncStop) setStatus(error.status);
      else {
        console.error("Sync failed", error);
        setStatus("error");
      }
    } finally {
      lock.unsubscribe();
    }
  }

  let running: Promise<void> | null = null;
  let isRequestedAgain = false;

  function sync(): Promise<void> {
    if (running !== null) {
      isRequestedAgain = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          isRequestedAgain = false;
          await runOnce();
        } while (isRequestedAgain && state.status === "synced");
      } catch (error) {
        // The local database itself cannot be read.
        console.error("Sync failed", error);
        setStatus("error");
      } finally {
        running = null;
      }
    })();
    return running;
  }

  function start(): () => void {
    const stop = new AbortController();
    const { signal } = stop;
    const onStop = (run: () => void) =>
      signal.addEventListener("abort", run, { once: true });

    window.addEventListener("online", () => void sync(), { signal });
    window.addEventListener("offline", () => setStatus("offline"), { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (isVisible()) void sync();
      },
      { signal },
    );
    const poll = setInterval(() => {
      // Only the person can end these two states.
      const isStuck = state.status === "locked" || state.status === "outdated";
      if (isVisible() && !isStuck) void sync();
    }, pollInterval);
    onStop(() => clearInterval(poll));

    let lastSeq = 0;
    let writeTimer: ReturnType<typeof setTimeout> | undefined;
    const queue = liveQuery(() => db.mutations.orderBy("seq").last()).subscribe(
      {
        next: (last) => {
          if (last === undefined || last.seq <= lastSeq) return;
          lastSeq = last.seq;
          clearTimeout(writeTimer);
          writeTimer = setTimeout(() => void sync(), writeDelay);
        },
        error: (error) => console.error("Sync cannot watch the queue", error),
      },
    );
    // Signed in or out, here or in another tab.
    let lastLock: string | undefined;
    const lock = liveQuery(() => readDeviceState(db)).subscribe({
      next: ({ lock: current }) => {
        const hasChanged = lastLock !== undefined && lastLock !== current;
        lastLock = current;
        if (hasChanged) void sync();
      },
      error: (error) => console.error("Sync cannot watch the lock", error),
    });
    onStop(() => {
      queue.unsubscribe();
      lock.unsubscribe();
      clearTimeout(writeTimer);
    });

    void sync();
    return () => stop.abort();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sync,
    start,
  };
}
