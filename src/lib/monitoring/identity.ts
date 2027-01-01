/**
 * The link between the application and Sentry in the browser. Sentry itself is
 * a chunk of its own (`./browser`), loaded only when the environment gives a
 * project address, and attaches itself here: this file is all the first load
 * carries.
 *
 * Nothing here throws: Sentry never gets in the way of the application.
 */

import { observed } from "./observed";
import type { SyncCounts } from "./scrub-telemetry";

/** The database of Sentry's offline queue, apart from the local database. */
export const OFFLINE_QUEUE_DB = "sentry-offline";
export const OFFLINE_QUEUE_STORE = "queue";

/** How long emptying the queue may take before it is left behind. */
const FORGET_TIMEOUT_MS = 3000;

/** Errors kept until the code of Sentry is loaded, at most. */
const MAX_WAITING = 20;

/** What the code of Sentry gives the application once it is loaded. */
export interface Monitor {
  /** `device`: eight hexadecimal characters (`shortDeviceId`). */
  identify(device: string): void;
  forget(): void;
  report(error: unknown): void;
  /** The router starts a navigation. */
  navigate(url: string, type: string): void;
  /** Something was written here, and waits for a sync. */
  gesture(name: string, startedAt: number): void;
  /** A sync, in the trace of the gestures it sends. */
  sync(run: () => Promise<SyncCounts>): unknown;
  /** Calls `send` as a step of the sync under way. */
  inSync(send: () => void): void;
}

let monitor: Monitor | undefined;
let device: string | undefined;
let waiting: unknown[] = [];
let forgottenAt = -Infinity;

function quietly(run: () => void): void {
  try {
    run();
  } catch {
    // See the top of the file.
  }
}

/** Whether the environment gives a project address: no address, no Sentry. */
export const monitoringEnabled = () =>
  Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);

/**
 * When this page last forgot a device (milliseconds since the epoch): what was
 * made before is not kept after.
 */
export const lastForgetAt = () => forgottenAt;

/** Called by the code of Sentry when it has started. */
export function attachMonitor(next: Monitor): void {
  monitor = next;
  const known = device;
  if (known !== undefined) quietly(() => next.identify(known));
  for (const error of waiting.splice(0)) quietly(() => next.report(error));
}

/** An error the application caught, and shows an error page for. */
export function reportError(error: unknown): void {
  if (monitor !== undefined) {
    const { report } = monitor;
    quietly(() => report(error));
  } else if (monitoringEnabled() && waiting.length < MAX_WAITING) {
    waiting.push(error);
  }
}

export function noteNavigation(url: string, type: string): void {
  quietly(() => monitor?.navigate(url, type));
}

/**
 * `name`: what was written, in words of the code (`update todos`).
 * `startedAt`: milliseconds since the epoch.
 */
export function noteGesture(name: string, startedAt: number): void {
  quietly(() => monitor?.gesture(name, startedAt));
}

export const observeSync = <Counts extends SyncCounts>(
  work: () => Promise<Counts>,
): Promise<Counts> => observed((run) => monitor?.sync(run), work);

/** A request of the sync under way: the server continues its trace. */
export function requestInSync<T>(send: () => Promise<T>): Promise<T> {
  let sent: Promise<T> | undefined;
  quietly(() =>
    monitor?.inSync(() => {
      sent = send();
    }),
  );
  return sent ?? send();
}

/** The device is signed in. */
export function identifyDevice(next: string): void {
  device = next;
  quietly(() => monitor?.identify(next));
}

/** Eight hexadecimal characters of a hash: short, and not the identifier. */
export async function shortDeviceId(id: string): Promise<string> {
  const bytes = new TextEncoder().encode(`monitoring:${id}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...hash.slice(0, 4)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Forgets the device in this page: also for a tab that sees another one sign
 * out. The queue is the same for all of them, and was emptied there.
 */
export function forgetDevice(): void {
  device = undefined;
  waiting = [];
  forgottenAt = Date.now();
  quietly(() => monitor?.forget());
}

/**
 * Empties the queue. The store is cleared, not the database deleted: Sentry
 * keeps its connection open, and a deletion would wait for it. A queue that
 * does not exist is not created.
 */
function clearOfflineQueue(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.open(OFFLINE_QUEUE_DB);
    request.onupgradeneeded = () => request.transaction?.abort();
    request.onerror = request.onblocked = () => resolve();
    request.onsuccess = () => {
      const database = request.result;
      const done = () => {
        database.close();
        resolve();
      };
      try {
        const transaction = database.transaction(
          OFFLINE_QUEUE_STORE,
          "readwrite",
        );
        transaction.objectStore(OFFLINE_QUEUE_STORE).clear();
        transaction.oncomplete = transaction.onabort = done;
      } catch {
        // No such store: nothing was kept.
        done();
      }
    };
  });
}

/**
 * Signing out: forgets the device, and empties the queue of the errors kept
 * offline. Never throws, and gives up after a few seconds; nobody needs to
 * wait for it.
 */
export async function forgetMonitoring(): Promise<void> {
  forgetDevice();
  if (!monitoringEnabled()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      clearOfflineQueue(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, FORGET_TIMEOUT_MS);
      }),
    ]);
  } catch {
    // A queue that cannot be emptied never fails a sign-out.
  } finally {
    clearTimeout(timer);
  }
  // An error taken out of the queue to be sent, just before it was emptied,
  // must not be put back.
  forgottenAt = Date.now();
}
