import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createLocalDb, type LocalDb } from "@/lib/local-db/db";
import { createTodo } from "@/lib/local-db/gestures";
import {
  openDevice,
  readDeviceState,
  signOutDevice,
} from "@/lib/local-db/device";
import { attachMonitor } from "@/lib/monitoring/identity";
import { fakeMonitor } from "@/lib/monitoring/testing";
import { newId } from "@/lib/model/ids";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { createSyncEngine, type SyncEngine } from "./engine";
import { SYNC_PATHS, type PushedMutation } from "./protocol";

const PLACE = { space: "pro" } as const;

let db: LocalDb;
let engine: SyncEngine;
/** What the server answers to each route; replaced by the tests. */
let onPush: (mutations: PushedMutation[]) => Response | Promise<Response>;
let onPull: (cursor: number) => Response | Promise<Response>;
let calls: string[];
let stop: (() => void) | undefined;

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** A server that applies everything, without any rule. */
function acceptAll(mutations: PushedMutation[]): Response {
  const rows = mutations.map(({ rowId, fields }, index) =>
    sampleTodo({
      ...(fields as Partial<Todo>),
      id: rowId,
      serverVersion: index + 1,
    }),
  );
  return json({
    results: mutations.map(({ id }) => ({ id, status: "applied" })),
    rows: { todos: rows },
    missing: [],
  });
}

const nothingNew = (cursor: number) =>
  json({ rows: {}, cursor, hasMore: false });

const setOnline = (isOnline: boolean) =>
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(isOnline);

beforeEach(async () => {
  db = createLocalDb(`engine-${newId()}`);
  await openDevice(db, "camille@example.test");
  onPush = acceptAll;
  onPull = nothingNew;
  calls = [];
  engine = createSyncEngine({
    db,
    writeDelay: 5,
    requestTimeout: 50,
    fetch: async (input, init) => {
      const body = JSON.parse(String(init?.body));
      const isPush = input === SYNC_PATHS.push;
      calls.push(isPush ? `push ${body.mutations.length}` : "pull");
      const answer = isPush ? onPush(body.mutations) : onPull(body.cursor);
      return Promise.race([
        answer,
        new Promise<never>((_, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal!.reason),
          );
        }),
      ]);
    },
  });
  setOnline(true);
});

afterEach(async () => {
  stop?.();
  stop = undefined;
  // A sync the test did not wait for ends before its database goes.
  await engine.sync();
  vi.restoreAllMocks();
  await db.delete();
});

const status = () => engine.getState().status;

describe("sync", () => {
  it("sends the queue, then asks what changed", async () => {
    await createTodo(db, { title: "Un", place: PLACE });
    await engine.sync();
    expect(calls).toEqual(["push 1", "pull"]);
    expect(await db.mutations.count()).toBe(0);
    expect(await db.todos.toArray()).toMatchObject([{ serverVersion: 1 }]);
    expect(status()).toBe("synced");
    expect(engine.getState().lastSyncedAt).not.toBeNull();
  });

  it("stores the changes page by page and goes on from there", async () => {
    const project = sampleProject({ serverVersion: 3 });
    const pages = [
      {
        rows: {
          projects: [project],
          todos: [
            sampleTodo({
              space: null,
              projectId: project.id,
              serverVersion: 2,
            }),
          ],
        },
        cursor: 2,
        hasMore: true,
      },
      { rows: { projects: [project] }, cursor: 3, hasMore: false },
    ];
    const cursors: number[] = [];
    onPull = (cursor) => {
      cursors.push(cursor);
      const page = pages.shift();
      return page ? json(page) : nothingNew(cursor);
    };
    await engine.sync();
    await engine.sync();
    expect(cursors).toEqual([0, 2, 3]);
    expect(await db.todos.count()).toBe(1);
    expect(await db.projects.toArray()).toEqual([project]);
  });

  it("drops a refused change for the row of the server, and says so", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await createTodo(db, { title: "Un", place: PLACE });
    onPush = ([mutation]) =>
      json({
        results: [{ id: mutation!.id, status: "rejected", reason: "no" }],
        rows: {},
        missing: [{ table: "todos", id }],
      });
    await engine.sync();
    expect(await db.todos.get(id)).toBeUndefined();
    expect(await db.mutations.count()).toBe(0);
    expect(logged).toHaveBeenCalledOnce();
  });
});

describe("a sync that fails keeps the queue", () => {
  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await createTodo(db, { title: "Un", place: PLACE });
  });

  it.each([
    ["the network fails", () => Promise.reject(new TypeError()), "offline"],
    ["nothing answers in time", () => new Promise(() => {}), "offline"],
    ["the server fails", () => json({ error: "unavailable" }, 500), "error"],
    [
      "a portal asks to sign in",
      () => new Response("<p>", { status: 401 }),
      "error",
    ],
    ["a portal answers in its place", () => new Response("<p>"), "error"],
    ["the answer has another shape", () => json({ results: 1 }), "error"],
    [
      "nothing is processed",
      () => json({ results: [], rows: {}, missing: [] }),
      "error",
    ],
    [
      "the server is older than the application",
      () => json({ error: "server_too_old" }, 503),
      "error",
    ],
    [
      "the application is too old",
      () => json({ error: "client_too_old" }, 426),
      "outdated",
    ],
  ])("when %s", async (_, answer, expected) => {
    onPush = answer as typeof onPush;
    await engine.sync();
    expect(status()).toBe(expected);
    expect(await db.mutations.count()).toBe(1);
    expect((await readDeviceState(db)).lock).toBe("open");

    onPush = acceptAll;
    await engine.sync();
    expect(status()).toBe("synced");
    expect(await db.mutations.count()).toBe(0);
  });

  it("locks the device when the session is refused, and loses nothing", async () => {
    onPush = () => json({ error: "unauthenticated" }, 401);
    await engine.sync();
    expect(status()).toBe("locked");
    expect(await db.mutations.count()).toBe(1);
    calls = [];
    await engine.sync();
    expect(calls).toEqual([]);

    onPush = acceptAll;
    await openDevice(db, "camille@example.test");
    await engine.sync();
    expect(await db.mutations.count()).toBe(0);
  });

  it("empties a device disconnected from another one", async () => {
    onPush = () => json({ error: "unauthenticated", wipe: true }, 401);
    await engine.sync();
    expect(status()).toBe("locked");
    expect(await db.todos.count()).toBe(0);
    expect(await db.mutations.count()).toBe(0);
  });

  it("gives up the request under way when the device signs out", async () => {
    // Its answer would give back the cookie that the sign-out takes away.
    engine = createSyncEngine({
      db,
      fetch: (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener("abort", () =>
            reject(init!.signal!.reason as Error),
          );
          void signOutDevice(db);
        }),
    });
    await engine.sync();
    expect(status()).toBe("locked");
  });

  it("sends fewer changes at once until they go through", async () => {
    for (let index = 0; index < 4; index += 1) {
      await createTodo(db, { title: `${index}`, place: PLACE });
    }
    onPush = (mutations) =>
      mutations.length > 2
        ? json({ error: "too_large" }, 413)
        : acceptAll(mutations);
    await engine.sync();
    await engine.sync();
    expect(calls).toEqual(["push 5", "push 2", "push 3"]);
    await engine.sync();
    await engine.sync();
    expect(await db.mutations.count()).toBe(0);
  });
});

describe("what starts a sync", () => {
  it("runs at launch, then after a write", async () => {
    stop = engine.start();
    await vi.waitFor(() => expect(status()).toBe("synced"));
    await createTodo(db, { title: "Un", place: PLACE });
    await vi.waitFor(() => expect(calls).toContain("push 1"));
  });

  it("goes on when the network comes back", async () => {
    setOnline(false);
    stop = engine.start();
    await createTodo(db, { title: "Un", place: PLACE });
    await vi.waitFor(() => expect(status()).toBe("offline"));
    expect(calls).toEqual([]);
    setOnline(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() =>
      expect(calls.slice(0, 2)).toEqual(["push 1", "pull"]),
    );
    await vi.waitFor(() => expect(status()).toBe("synced"));
  });

  it("runs when the application comes back to the foreground", async () => {
    stop = engine.start();
    await vi.waitFor(() => expect(status()).toBe("synced"));
    calls = [];
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(calls).toEqual(["pull"]));
  });

  it("stops with the application", async () => {
    engine.start()();
    await engine.sync();
    calls = [];
    window.dispatchEvent(new Event("online"));
    await createTodo(db, { title: "Un", place: PLACE });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calls).toEqual([]);
  });
});

it("tells Sentry what was written here, then what a sync moved", async () => {
  const gesture = vi.fn();
  const moved: object[] = [];
  attachMonitor(
    fakeMonitor({
      gesture,
      sync: async (run) => moved.push(await run()),
    }),
  );
  await createTodo(db, { title: "Rapport annuel", place: PLACE });
  expect(gesture.mock.calls).toEqual([["create todos", expect.any(Number)]]);
  onPull = (cursor) =>
    json({
      rows: { todos: [sampleTodo({ serverVersion: 5 })] },
      cursor: Math.max(cursor, 5),
      hasMore: false,
    });
  await engine.sync();
  await vi.waitFor(() => expect(moved).toEqual([{ sent: 1, received: 1 }]));
  attachMonitor(fakeMonitor());
});
