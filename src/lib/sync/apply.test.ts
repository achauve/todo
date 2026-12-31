import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createLocalDb, type LocalDb } from "@/lib/local-db/db";
import {
  createTodo,
  deleteTodo,
  setTodoStatus,
  updateTodo,
} from "@/lib/local-db/gestures";
import {
  DeviceLockedError,
  applyRefusal,
  readDeviceState,
  openDevice,
} from "@/lib/local-db/device";
import { readCursor, readKnownVersion } from "@/lib/local-db/sync-meta";
import { newId } from "@/lib/model/ids";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { applyPullResponse, applyPushResponse } from "./apply";

let db: LocalDb;

beforeEach(async () => {
  db = createLocalDb(`apply-${newId()}`);
  await openDevice(db, "camille@example.test");
});
afterEach(() => db.delete());

const pulled = (todo: Todo) => ({
  rows: { todos: [todo] },
  cursor: todo.serverVersion!,
  hasMore: false,
});

describe("what the server answers", () => {
  it("replaces a row, and keeps the pending changes on top", async () => {
    const row = sampleTodo({ serverVersion: 2 });
    await applyPullResponse(db, pulled(row));
    await updateTodo(db, row.id, { title: "Un" });
    await updateTodo(db, row.id, { title: "Deux" });
    await setTodoStatus(db, row.id, "done");
    const received = { ...row, title: "Mac", note: "Mac", serverVersion: 5 };
    await applyPullResponse(db, pulled(received));
    expect(await db.todos.get(row.id)).toMatchObject({
      title: "Deux",
      note: "Mac",
      status: "done",
      serverVersion: 5,
    });
    await deleteTodo(db, row.id);
    await applyPullResponse(db, pulled({ ...received, serverVersion: 6 }));
    expect((await db.todos.get(row.id))?.deletedAt).not.toBeNull();
    expect(await db.mutations.count()).toBe(4);
  });

  it("keeps a change made while the push that came before was sent", async () => {
    const id = await createTodo(db, { title: "Un", place: { space: "pro" } });
    const [sent] = await db.mutations.toArray();
    await updateTodo(db, id, { title: "Deux" });
    await applyPushResponse(db, {
      results: [{ id: sent!.id, status: "applied" }],
      rows: { todos: [sampleTodo({ id, title: "Un", serverVersion: 1 })] },
      missing: [],
    });
    expect(await db.todos.get(id)).toMatchObject({
      title: "Deux",
      serverVersion: 1,
    });
    expect(await db.mutations.count()).toBe(1);
  });

  it("never goes back to an older version of a row", async () => {
    const row = sampleTodo({ title: "Récente", serverVersion: 9 });
    await applyPullResponse(db, pulled(row));
    const older = { ...row, title: "Ancienne", serverVersion: 4 };
    await applyPullResponse(db, pulled(older));
    expect(await db.todos.get(row.id)).toEqual(row);
    expect(await readCursor(db)).toBe(9);
  });

  it("does not take the answer to a push for everything below it", async () => {
    await applyPushResponse(db, {
      results: [],
      rows: { todos: [sampleTodo({ serverVersion: 9 })] },
      missing: [],
    });
    expect(await readCursor(db)).toBe(0);
    expect(await readKnownVersion(db)).toBe(9);
  });

  it("is dropped once the device is locked", async () => {
    const device = await readDeviceState(db);
    if (device.lock !== "open") throw new Error("The device must be open");
    await applyRefusal(db, device.signInId, { wipe: false });
    await expect(
      applyPullResponse(db, pulled(sampleTodo({ serverVersion: 1 }))),
    ).rejects.toThrow(DeviceLockedError);
    expect(await db.todos.count()).toBe(0);
  });
});
