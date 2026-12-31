import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { newId } from "@/lib/model/ids";
import { sampleTodo } from "@/lib/model/samples";

import { createLocalDb, type LocalDb } from "./db";
import {
  createProject,
  createTodo,
  deleteProject,
  deleteTodo,
  restoreTodo,
  setTodoStatus,
  updateProject,
  updateTodo,
} from "./gestures";
import {
  DeviceLockedError,
  applyRefusal,
  openDevice,
  readDeviceState,
} from "./device";
import { countPendingGestures } from "./mutations";
import { advanceKnownVersion } from "./sync-meta";
import { RowNotFoundError, write } from "./write";

const NOON = new Date("2027-01-04T12:00:00.000Z");
const LATER = new Date("2027-01-04T13:00:00.000Z");
const PRO = { space: "pro" } as const;

let db: LocalDb;

beforeEach(async () => {
  db = createLocalDb(`gestures-${newId()}`);
  await openDevice(db, "camille@example.test");
});
afterEach(() => db.delete());

async function refuseSession(): Promise<void> {
  const device = await readDeviceState(db);
  if (device.lock !== "open") throw new Error("The device must be open");
  await applyRefusal(db, device.signInId, { wipe: false });
}

const queue = () => db.mutations.orderBy("seq").toArray();

describe("gestures", () => {
  it("notes a todo and queues it whole", async () => {
    const id = await createTodo(
      db,
      { title: "  Appeler Paul ", place: PRO, note: "", dueOn: "2027-01-08" },
      { now: NOON },
    );
    const time = NOON.toISOString();
    const fields = {
      title: "Appeler Paul",
      note: null,
      space: "pro",
      projectId: null,
      plannedOn: null,
      dueOn: "2027-01-08",
      status: "open",
      statusAt: time,
      notedAt: time,
    };
    expect(await db.todos.get(id)).toMatchObject({
      ...fields,
      serverVersion: null,
      deletedAt: null,
    });
    expect(await queue()).toMatchObject([
      {
        table: "todos",
        rowId: id,
        type: "create",
        fields,
        baseVersion: 0,
        knownVersion: 0,
        actedAt: time,
      },
    ]);
  });

  it("queues only what changes", async () => {
    const id = await createTodo(db, { title: "Un", place: PRO });
    expect(await updateTodo(db, id, { title: "Un", dueOn: "2027-01-08" })).toBe(
      true,
    );
    expect(await updateTodo(db, id, { title: "Un " })).toBe(false);
    expect((await queue()).slice(1)).toMatchObject([
      { type: "update", fields: { dueOn: "2027-01-08" } },
    ]);
    expect(Object.keys((await queue())[1]!.fields)).toEqual(["dueOn"]);
  });

  it("leaves out what is undefined", async () => {
    const id = await createTodo(db, { title: "Appeler Paul", place: PRO });
    await updateTodo(db, id, { title: "Appeler Paule", plannedOn: undefined });
    expect(await updateTodo(db, id, { title: undefined })).toBe(false);
    expect((await queue()).slice(1)).toMatchObject([
      { fields: { title: "Appeler Paule" } },
    ]);
    expect((await queue())[1]!.fields).not.toHaveProperty("plannedOn");
  });

  it("sends a status with its time, and a place whole", async () => {
    const projectId = await createProject(db, { name: "Travaux", ...PRO });
    const id = await createTodo(db, { title: "Un", place: PRO });
    await setTodoStatus(db, id, "done", { now: LATER });
    await updateTodo(db, id, { place: { projectId } });
    expect((await queue()).slice(2).map(({ fields }) => fields)).toEqual([
      { status: "done", statusAt: LATER.toISOString() },
      { space: null, projectId },
    ]);
    expect(await setTodoStatus(db, id, "done")).toBe(false);
  });

  it("deletes, then brings back", async () => {
    const id = await createTodo(db, { title: "Un", place: PRO });
    expect(await deleteTodo(db, id, { now: NOON })).toBe(true);
    expect((await db.todos.get(id))?.deletedAt).toBe(NOON.toISOString());
    expect(await deleteTodo(db, id)).toBe(false);
    expect(await restoreTodo(db, id)).toBe(true);
    expect((await db.todos.get(id))?.deletedAt).toBeNull();
    expect((await queue()).slice(1)).toMatchObject([
      { type: "delete", fields: {} },
      { type: "update", fields: { deletedAt: null } },
    ]);
  });

  it("archives and deletes a project without touching its todos", async () => {
    const projectId = await createProject(db, { name: "Travaux", ...PRO });
    const id = await createTodo(db, { title: "Un", place: { projectId } });
    const before = await db.todos.get(id);
    await updateProject(db, projectId, { archived: true });
    await deleteProject(db, projectId);
    expect(await db.todos.get(id)).toEqual(before);
    expect(await countPendingGestures(db)).toBe(4);
  });

  it("writes nothing at all when one part is invalid", async () => {
    const gesture = write(db, async (tx) => {
      await tx.create("projects", { name: "Un", ...PRO, archived: false });
      await tx.create("projects", { name: " ", ...PRO, archived: false });
    });
    await expect(gesture).rejects.toThrow();
    expect(await db.projects.count()).toBe(0);
    expect(await db.mutations.count()).toBe(0);
  });

  it("counts a gesture that writes several rows once", async () => {
    await write(db, async (tx) => {
      const row = { ...PRO, archived: false };
      await tx.create("projects", { name: "Un", ...row });
      await tx.create("projects", { name: "Deux", ...row });
    });
    expect(await db.mutations.count()).toBe(2);
    expect(await countPendingGestures(db)).toBe(1);
  });

  it("refuses a row or a project this device does not have", async () => {
    await expect(deleteTodo(db, newId())).rejects.toThrow(RowNotFoundError);
    const place = { projectId: newId() };
    await expect(createTodo(db, { title: "Un", place })).rejects.toThrow(
      RowNotFoundError,
    );
    expect(await db.todos.count()).toBe(0);
  });

  it("writes nothing once the device is locked", async () => {
    await refuseSession();
    await expect(createTodo(db, { title: "Un", place: PRO })).rejects.toThrow(
      DeviceLockedError,
    );
    expect(await db.todos.count()).toBe(0);
  });

  it("says which version of the row it was made on", async () => {
    const row = sampleTodo({ serverVersion: 7 });
    await db.todos.add(row);
    await advanceKnownVersion(db, 9);
    await updateTodo(db, row.id, { title: "Un" });
    // The answer to something else arrives while this one waits.
    await db.todos.update(row.id, { serverVersion: 12 });
    await advanceKnownVersion(db, 12);
    await updateTodo(db, row.id, { title: "Deux" });
    await updateTodo(db, row.id, { note: "Autre champ" });
    await deleteTodo(db, row.id);
    expect(
      (await queue()).map((entry) => [entry.baseVersion, entry.knownVersion]),
    ).toEqual([
      [7, 9],
      // It replaces a title that hides the one of the server.
      [7, 9],
      [12, 12],
      [7, 9],
    ]);
  });
});
