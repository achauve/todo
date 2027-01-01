/** Every conflict case of docs/adr/0002-sync-conflicts.md, on Postgres. */
import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Todo } from "@/lib/model/schema";

import { TestDevice, at, openSyncDatabase, serverTodos } from "./testing";

let client: Client;
let close: () => Promise<void>;
let phone: TestDevice;
let mac: TestDevice;

beforeAll(async () => {
  ({ client, close } = await openSyncDatabase());
});
afterAll(() => close());

beforeEach(async () => {
  await client.query(
    "truncate todos, projects, sync_mutations, sync_writes cascade",
  );
  phone = new TestDevice(client);
  mac = new TestDevice(client);
});

/** A todo both devices know. */
async function sharedTodo(changes: Partial<Todo> = {}): Promise<string> {
  const id = phone.createTodo(changes);
  await phone.sync();
  await mac.pull();
  return id;
}

/** The todo and the versions of it set aside. */
async function versionsOf(id: string) {
  const todos = await serverTodos(client);
  return {
    row: todos.find((todo) => todo.id === id)!,
    copies: todos.filter(({ conflictOf }) => conflictOf !== null),
  };
}

const NO_CONFLICT = {
  conflictKind: null,
  conflictOf: null,
  conflictAt: null,
};

describe("edit against edit", () => {
  it("keeps both titles: the second to arrive goes to a flagged copy", async () => {
    const id = await sharedTodo({ title: "Appeler Paul", note: "Le matin" });
    phone.edit(id, { title: "Appeler Paul demain" }, at("09:00"));
    mac.edit(id, { title: "Appeler Paule" }, at("09:30"));
    expect(await phone.sync()).toMatchObject([{ status: "applied" }]);
    const [result] = await mac.sync();

    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ title: "Appeler Paul demain", ...NO_CONFLICT });
    expect(copies).toMatchObject([
      {
        title: "Appeler Paule",
        note: "Le matin",
        conflictKind: "edit",
        conflictOf: id,
        conflictAt: at("09:30"),
        deletedAt: null,
      },
    ]);
    expect(result).toMatchObject({
      status: "conflict",
      conflict: { kind: "edit", rowId: copies[0]!.id },
    });
  });

  it.each([
    ["note", { note: "Une" }, { note: "Deux" }],
    ["plannedOn", { plannedOn: "2027-01-05" }, { plannedOn: "2027-01-06" }],
    ["dueOn", { dueOn: "2027-01-05" }, { dueOn: null }],
    ["priority", { priority: "P0" }, { priority: "P2" }],
  ])("duplicates a %s changed on both sides", async (_, first, second) => {
    const id = await sharedTodo({ dueOn: "2027-01-10" });
    phone.edit(id, first);
    mac.edit(id, second);
    await phone.sync();
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject(first);
    expect(copies).toMatchObject([{ ...second, conflictOf: id }]);
  });

  it("merges different fields without a conflict", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Appeler Paul demain" });
    mac.edit(id, { note: "Numéro dans le mail" });
    await phone.sync();
    expect(await mac.sync()).toMatchObject([{ status: "applied" }]);
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({
      title: "Appeler Paul demain",
      note: "Numéro dans le mail",
      ...NO_CONFLICT,
    });
    expect(copies).toEqual([]);
  });

  it("has no conflict when both sides wrote the same value", async () => {
    const id = await sharedTodo();
    phone.edit(id, { dueOn: "2027-01-08" });
    mac.edit(id, { dueOn: "2027-01-08" });
    await phone.sync();
    expect(await mac.sync()).toMatchObject([{ status: "applied" }]);
    expect((await versionsOf(id)).copies).toEqual([]);
  });

  it("has no conflict once the other version was received", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Un" });
    await phone.sync();
    await mac.sync();
    mac.edit(id, { title: "Deux" });
    expect(await mac.sync()).toMatchObject([{ status: "applied" }]);
    const { row, copies } = await versionsOf(id);
    expect(row.title).toBe("Deux");
    expect(copies).toEqual([]);
  });

  it("settles the space and the project of a todo as one value", async () => {
    const id = await sharedTodo({ space: "pro" });
    const projectId = phone.createProject({ space: "pro" });
    phone.edit(id, { space: null, projectId });
    mac.edit(id, { space: "perso", projectId: null });
    await phone.sync();
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ space: null, projectId });
    expect(copies).toMatchObject([{ space: "perso", projectId: null }]);
  });

  it("duplicates a project renamed on both sides, and leaves its todos", async () => {
    const projectId = phone.createProject({ name: "Travaux" });
    const id = phone.createTodo({ space: null, projectId });
    await phone.sync();
    await mac.sync();
    phone.update("projects", projectId, { name: "Travaux cuisine" });
    mac.update("projects", projectId, { name: "Travaux salon" });
    await phone.sync();
    await mac.sync();
    const names = [...mac.rows.values()].filter((row) => "name" in row);
    expect(names).toHaveLength(2);
    expect(mac.rows.get(projectId)).toMatchObject({ name: "Travaux cuisine" });
    expect(names).toContainEqual(
      expect.objectContaining({
        name: "Travaux salon",
        conflictOf: projectId,
        conflictKind: "edit",
      }),
    );
    expect((await versionsOf(id)).row.projectId).toBe(projectId);
  });
});

describe("what a device does next on a version set aside", () => {
  it("continues the copy: one offline session, one copy", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    mac.edit(id, { title: "Mac, corrigé" });
    mac.edit(id, { note: "Ajoutée sur le Mac" });
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ title: "Téléphone", note: null });
    expect(copies).toMatchObject([
      { title: "Mac, corrigé", note: "Ajoutée sur le Mac" },
    ]);
  });

  it("continues it too when the first answer was lost", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    await mac.push({ loseAnswer: true });
    mac.edit(id, { title: "Mac, corrigé" });
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row.title).toBe("Téléphone");
    expect(copies).toMatchObject([{ title: "Mac, corrigé" }]);
  });

  it("aims at the row in place once the device has the copy", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    mac.edit(id, { title: "Mac" });
    await phone.sync();
    await mac.sync();
    mac.edit(id, { title: "Tranché" });
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row.title).toBe("Tranché");
    expect(copies).toMatchObject([{ title: "Mac" }]);
  });

  it("brings back a copy sorted out meanwhile rather than lose a text", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    await mac.push({ loseAnswer: true });
    mac.edit(id, { note: "Tapée hors ligne" }, at("11:00"));
    await phone.pull();
    const [copy] = (await versionsOf(id)).copies;
    phone.remove(copy!.id);
    await phone.sync();
    await mac.sync();
    expect((await versionsOf(id)).copies).toMatchObject([
      { title: "Mac", note: "Tapée hors ligne", deletedAt: null },
    ]);
  });
});

describe("edit against delete", () => {
  it("keeps the todo when the modification arrives second", async () => {
    const id = await sharedTodo();
    phone.remove(id, at("09:00"));
    mac.edit(id, { title: "Appeler Paul demain" }, at("09:30"));
    await phone.sync();
    expect(await mac.sync()).toMatchObject([
      { status: "conflict", conflict: { kind: "delete", rowId: id } },
    ]);
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({
      title: "Appeler Paul demain",
      deletedAt: null,
      conflictKind: "delete",
      conflictOf: null,
      conflictAt: at("09:00"),
    });
    expect(copies).toEqual([]);
  });

  it("keeps the todo when the deletion arrives second", async () => {
    const id = await sharedTodo();
    mac.edit(id, { title: "Appeler Paul demain" }, at("09:30"));
    phone.remove(id, at("09:00"));
    await mac.sync();
    expect(await phone.sync()).toMatchObject([
      { status: "conflict", conflict: { kind: "delete", rowId: id } },
    ]);
    expect((await versionsOf(id)).row).toMatchObject({
      title: "Appeler Paul demain",
      deletedAt: null,
      conflictKind: "delete",
      conflictAt: at("09:00"),
    });
  });

  it.each([true, false])(
    "leaves no mention once the deletion is taken back (sent together: %s)",
    async (isTogether) => {
      const id = await sharedTodo();
      phone.edit(id, { title: "Appeler Paul demain" });
      await phone.sync();
      mac.remove(id);
      if (!isTogether) await mac.push({ loseAnswer: true });
      mac.edit(id, { deletedAt: null });
      await mac.sync();
      const { row, copies } = await versionsOf(id);
      expect(row).toMatchObject({
        title: "Appeler Paul demain",
        deletedAt: null,
        ...NO_CONFLICT,
      });
      expect(copies).toEqual([]);
    },
  );

  it("keeps the mention of a deletion another device made", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Appeler Paul demain" });
    mac.remove(id);
    await mac.sync();
    await phone.sync();
    mac.edit(id, { deletedAt: null });
    await mac.sync();
    expect((await versionsOf(id)).row).toMatchObject({
      title: "Appeler Paul demain",
      conflictKind: "delete",
    });
  });

  it("makes both versions stay when one was changed, then deleted", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Un" });
    mac.edit(id, { title: "Deux" });
    mac.remove(id);
    await phone.sync();
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ title: "Un", deletedAt: null });
    expect(copies).toMatchObject([{ title: "Deux", deletedAt: null }]);
  });

  it("makes no copy of what is typed next in the todo kept", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    phone.remove(id);
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    mac.edit(id, { title: "Mac, corrigé" });
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({
      title: "Mac, corrigé",
      deletedAt: null,
      conflictKind: "delete",
    });
    expect(copies).toEqual([]);
  });

  it("keeps a todo done on one side and deleted on the other", async () => {
    const id = await sharedTodo();
    phone.remove(id);
    mac.setStatus(id, "done", at("09:30"));
    await phone.sync();
    await mac.sync();
    expect((await versionsOf(id)).row).toMatchObject({
      status: "done",
      deletedAt: null,
      conflictKind: "delete",
    });
  });

  it("deletes for good when both devices deleted", async () => {
    const id = await sharedTodo();
    phone.remove(id);
    mac.remove(id);
    await phone.sync();
    expect(await mac.sync()).toMatchObject([{ status: "applied" }]);
    expect((await versionsOf(id)).row).toMatchObject({
      deletedAt: at("10:00"),
      ...NO_CONFLICT,
    });
  });

  it("deletes for good once the modification was received", async () => {
    const id = await sharedTodo();
    mac.edit(id, { title: "Appeler Paul demain" });
    await mac.sync();
    await phone.sync();
    phone.remove(id);
    expect(await phone.sync()).toMatchObject([{ status: "applied" }]);
    expect((await versionsOf(id)).row.deletedAt).toBe(at("10:00"));
  });

  it("does not bring a deleted todo back for a change that changes nothing", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Pareil" });
    phone.remove(id);
    mac.edit(id, { title: "Pareil" });
    await phone.sync();
    await mac.sync();
    expect((await versionsOf(id)).row).toMatchObject({
      deletedAt: at("10:00"),
      ...NO_CONFLICT,
    });
  });

  it("keeps a todo put in a project deleted on the other side", async () => {
    const id = await sharedTodo({ space: "perso" });
    const projectId = phone.createProject({ space: "pro" });
    await phone.sync();
    await mac.sync();
    phone.remove(projectId, at("09:00"), "projects");
    mac.edit(id, { space: null, projectId });
    await phone.sync();
    expect(await mac.sync()).toMatchObject([{ status: "applied" }]);
    await phone.pull();
    // No conflict: without its project, it stays in the space it had.
    for (const device of [phone, mac]) {
      expect(device.rows.get(id)).toMatchObject({ projectId, deletedAt: null });
      expect(device.rows.get(projectId)).toMatchObject({
        space: "pro",
        deletedAt: at("09:00"),
      });
    }
  });
});

describe("the status: the last gesture wins", () => {
  it.each([
    ["first", ["phone", "mac"]],
    ["last", ["mac", "phone"]],
  ])("whichever arrives %s", async (_, order) => {
    const id = await sharedTodo();
    phone.setStatus(id, "waiting", at("09:00"));
    mac.setStatus(id, "done", at("09:30"));
    for (const name of order) await { phone, mac }[name]!.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({
      status: "done",
      statusAt: at("09:30"),
      ...NO_CONFLICT,
    });
    expect(copies).toEqual([]);
  });

  it("wins knowingly even from a device whose clock is behind", async () => {
    const id = await sharedTodo();
    phone.setStatus(id, "done", at("09:30"));
    await phone.sync();
    await mac.sync();
    mac.setStatus(id, "open", at("09:00"));
    await mac.sync();
    expect((await versionsOf(id)).row).toMatchObject({
      status: "open",
      statusAt: at("09:30"),
    });
  });

  it("does not let a clock ahead win for ever", async () => {
    const id = await sharedTodo();
    phone.setStatus(id, "done", "2030-01-01T00:00:00.000Z");
    await phone.sync();
    expect((await versionsOf(id)).row.statusAt).toBe(at("12:00"));
  });

  it("does not make a copy with a title changed on the other side", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Appeler Paul demain" });
    mac.setStatus(id, "done", at("09:30"));
    await phone.sync();
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ title: "Appeler Paul demain", status: "done" });
    expect(copies).toEqual([]);
  });

  it("is the one of the todo in all its versions", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    mac.setStatus(id, "done", at("09:30"));
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ title: "Téléphone", status: "done" });
    expect(copies).toMatchObject([{ title: "Mac", status: "done" }]);
  });

  it("goes to the row in place when its gesture also changed a title", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    const statusAt = at("09:30");
    mac.edit(id, { title: "Mac", status: "done", statusAt });
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ title: "Téléphone", status: "done", statusAt });
    expect(copies).toMatchObject([{ title: "Mac", status: "done", statusAt }]);
  });

  it("does not bring back a todo whose version lives on in a copy", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    await mac.push({ loseAnswer: true });
    phone.remove(id);
    await phone.sync();
    mac.setStatus(id, "done", at("11:00"));
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row).toMatchObject({ deletedAt: at("10:00"), ...NO_CONFLICT });
    expect(copies).toMatchObject([{ title: "Mac", status: "done" }]);
  });

  it("reaches the copy from the device that does not know it", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    await phone.sync();
    mac.edit(id, { title: "Mac" });
    await mac.sync();
    phone.setStatus(id, "done", at("09:30"));
    await phone.sync();
    const { row, copies } = await versionsOf(id);
    expect(row.status).toBe("done");
    expect(copies).toMatchObject([{ status: "done" }]);
  });

  it("changes one version only once both are on the device", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    mac.edit(id, { title: "Mac" });
    await phone.sync();
    await mac.sync();
    mac.setStatus(id, "done", at("11:00"));
    await mac.sync();
    const { row, copies } = await versionsOf(id);
    expect(row.status).toBe("done");
    expect(copies).toMatchObject([{ status: "open" }]);
  });
});

describe("a conflict sorted out", () => {
  const CLEARED = { conflictOf: null, conflictKind: null, conflictAt: null };

  it("leaves two ordinary todos when both versions are kept", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    mac.edit(id, { title: "Mac" });
    await phone.sync();
    await mac.sync();
    const [copy] = (await versionsOf(id)).copies;
    mac.edit(copy!.id, CLEARED);
    await mac.sync();
    await phone.pull();
    expect(phone.rows.get(id)).toMatchObject({ title: "Téléphone" });
    expect(phone.rows.get(copy!.id)).toMatchObject({
      title: "Mac",
      ...NO_CONFLICT,
    });
  });

  it("clears the mention of a todo kept against a deletion", async () => {
    const id = await sharedTodo();
    phone.remove(id);
    mac.edit(id, { title: "Mac" });
    await phone.sync();
    await mac.sync();
    mac.edit(id, CLEARED);
    await mac.sync();
    expect((await versionsOf(id)).row).toMatchObject({
      title: "Mac",
      deletedAt: null,
      ...NO_CONFLICT,
    });
  });

  it("keeps a mention put back by a third device meanwhile", async () => {
    const tablet = new TestDevice(client);
    const id = await sharedTodo();
    phone.remove(id);
    mac.edit(id, { title: "Mac" });
    await phone.sync();
    await mac.sync();
    await tablet.pull();
    tablet.remove(id, at("11:00"));
    await phone.pull();
    phone.edit(id, { ...CLEARED, title: "Téléphone" });
    await phone.sync();
    await tablet.sync();
    mac.edit(id, CLEARED);
    await mac.sync();
    expect((await versionsOf(id)).row).toMatchObject({
      title: "Téléphone",
      conflictKind: "delete",
      conflictAt: at("11:00"),
    });
  });

  it("has its mentions again when the choice is undone", async () => {
    const id = await sharedTodo();
    phone.edit(id, { title: "Téléphone" });
    mac.edit(id, { title: "Mac" });
    await phone.sync();
    await mac.sync();
    const [copy] = (await versionsOf(id)).copies;
    const { conflictOf, conflictKind, conflictAt } = copy!;
    mac.edit(copy!.id, CLEARED);
    await mac.sync();
    mac.edit(copy!.id, { conflictOf, conflictKind, conflictAt });
    expect(await mac.sync()).toMatchObject([{ status: "applied" }]);
    expect((await versionsOf(id)).copies).toMatchObject([
      { id: copy!.id, title: "Mac", conflictOf, conflictKind, conflictAt },
    ]);
  });

  it("brings a deleted todo back with « Annuler »", async () => {
    const id = await sharedTodo();
    phone.remove(id);
    phone.edit(id, { deletedAt: null });
    expect(await phone.sync()).toMatchObject([
      { status: "applied" },
      { status: "applied" },
    ]);
    expect((await versionsOf(id)).row).toMatchObject({
      deletedAt: null,
      ...NO_CONFLICT,
    });
  });
});
