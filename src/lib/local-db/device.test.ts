import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sampleTodo } from "@/lib/model/samples";
import { OFFLINE_QUEUE_DB } from "@/lib/monitoring/identity";
import { queueSize, seedQueue } from "@/lib/monitoring/testing";

import { createLocalDb, type LocalDb } from "./db";
import {
  DeviceLockedError,
  applyRefusal,
  confirmRevocation,
  openDevice,
  readDeviceState,
  refuseIfLocked,
  signOutDevice,
} from "./device";

const EMAIL = "camille@example.test";

let db: LocalDb;

beforeEach(() => {
  db = createLocalDb("todo-device-test");
});

afterEach(async () => {
  await db.delete();
});

const lockOf = async () => (await readDeviceState(db)).lock;

async function signIn(): Promise<string> {
  await openDevice(db, EMAIL);
  const state = await readDeviceState(db);
  if (state.lock !== "open") throw new Error("The device must be open");
  return state.signInId;
}

describe("the lock of the device", () => {
  it("is closed until the first sign-in", async () => {
    expect(await lockOf()).toBe("neverSignedIn");
    await signIn();
    expect(await readDeviceState(db)).toMatchObject({
      lock: "open",
      email: EMAIL,
    });
  });

  it("refuses every write unless the device is open", async () => {
    await expect(refuseIfLocked(db)).rejects.toBeInstanceOf(DeviceLockedError);
    const signInId = await signIn();
    await expect(refuseIfLocked(db)).resolves.toBeUndefined();
    await applyRefusal(db, signInId, { wipe: false });
    await expect(refuseIfLocked(db)).rejects.toMatchObject({
      lock: "sessionRefused",
    });
  });

  it("stops a write that began before it, whichever comes first", async () => {
    await signIn();
    const write = db.transaction("rw", db.meta, db.todos, async () => {
      await refuseIfLocked(db);
      await db.todos.add(sampleTodo());
    });
    await Promise.allSettled([write, signOutDevice(db)]);
    expect(await db.todos.count()).toBe(0);
  });
});

describe("a refusal of the server", () => {
  it("locks the device and keeps everything, until the next sign-in", async () => {
    const signInId = await signIn();
    await db.todos.add(sampleTodo());

    expect(await applyRefusal(db, signInId, { wipe: false })).toBe(true);
    expect(await readDeviceState(db)).toMatchObject({
      lock: "sessionRefused",
      email: EMAIL,
    });
    await signIn();
    expect(await db.todos.count()).toBe(1);
  });

  it("empties the device when it was disconnected from another one", async () => {
    const signInId = await signIn();
    await db.todos.add(sampleTodo());

    expect(await applyRefusal(db, signInId, { wipe: true })).toBe(true);
    expect(await db.todos.count()).toBe(0);
    expect(await readDeviceState(db)).toEqual({
      lock: "signedOut",
      revocationPending: true,
      fromElsewhere: true,
    });
  });

  it.each([true, false])(
    "is ignored when it answers a previous sign-in (wipe: %s)",
    async (wipe) => {
      const previous = await signIn();
      await signIn();
      await db.todos.add(sampleTodo());

      expect(await applyRefusal(db, previous, { wipe })).toBe(false);
      expect(await lockOf()).toBe("open");
      expect(await db.todos.count()).toBe(1);
    },
  );
});

describe("signing out", () => {
  it("empties every table, and remembers to tell the server", async () => {
    await signIn();
    await db.todos.add(sampleTodo());
    await db.meta.put({ key: "other", value: 1 });

    await signOutDevice(db);
    expect(await db.todos.count()).toBe(0);
    expect(await db.meta.toArray()).toHaveLength(1);
    expect(await readDeviceState(db)).toEqual({
      lock: "signedOut",
      revocationPending: true,
      fromElsewhere: false,
    });

    await confirmRevocation(db);
    expect(await readDeviceState(db)).toMatchObject({
      revocationPending: false,
    });
  });

  it("is not undone by a late answer of the server", async () => {
    await signIn();
    await confirmRevocation(db);
    expect(await lockOf()).toBe("open");
  });
});

describe("the errors that Sentry kept offline", () => {
  let queue: IDBDatabase;

  beforeEach(async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o0.example.test/1");
    queue = await seedQueue(3);
  });

  afterEach(() => {
    queue.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("go when the device empties itself, here or from another device", async () => {
    await signIn();
    await signOutDevice(db);
    await vi.waitFor(async () => expect(await queueSize(queue)).toBe(0));

    (await seedQueue(2)).close();
    await applyRefusal(db, await signIn(), { wipe: true });
    await vi.waitFor(async () => expect(await queueSize(queue)).toBe(0));
  });

  it("stay when the device only locks, or is no longer the one refused", async () => {
    await applyRefusal(db, "another sign-in", { wipe: true });
    await applyRefusal(db, await signIn(), { wipe: false });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await queueSize(queue)).toBe(3);
  });

  it("never hold a sign-out back", async () => {
    await signIn();
    const open = indexedDB.open.bind(indexedDB);
    vi.spyOn(indexedDB, "open").mockImplementation((name, version) => {
      if (name === OFFLINE_QUEUE_DB) return {} as IDBOpenDBRequest;
      return open(name, version);
    });
    await signOutDevice(db);
    expect(await lockOf()).toBe("signedOut");
  });
});
