import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { connect } from "@/db/connection";
import { newId } from "@/lib/model/ids";

import { readChanges } from "./pull";
import { SYNC_LOCK, processPush } from "./push";
import {
  TestDevice,
  at,
  inTransaction,
  openSyncDatabase,
  serverTodos,
} from "./testing";

let client: Client;
let close: () => Promise<void>;
let device: TestDevice;

beforeAll(async () => {
  ({ client, close } = await openSyncDatabase());
});
afterAll(() => close());
beforeEach(async () => {
  await client.query(
    "truncate todos, projects, sync_mutations, sync_writes cascade",
  );
  device = new TestDevice(client);
});

const count = async (table: string) =>
  Number((await client.query(`select count(*) from ${table}`)).rows[0].count);

describe("push", () => {
  it("applies nothing twice when the answer was lost", async () => {
    const id = device.createTodo({ title: "Un" });
    device.edit(id, { title: "Deux" });
    const first = await device.push({ loseAnswer: true });
    const [before] = await serverTodos(client);
    const second = await device.push();
    expect(second.results).toEqual(first.results);
    expect(await serverTodos(client)).toEqual([before]);
    expect(await count("sync_mutations")).toBe(2);
  });

  it("rejects what is invalid, and only that", async () => {
    const good = device.createTodo({ title: "Bon" });
    device.createTodo({ title: "   " });
    device.createTodo({ space: null, projectId: newId() });
    device.edit(newId(), { title: "Inconnu" });
    device.edit(good, { serverVersion: 1 });
    device.edit(good, { deletedAt: at("09:00") });
    device.edit(good, { conflictKind: "delete" });
    device.edit(good, { status: "done" });
    device.edit(good, { projectId: null });
    device.edit(good, { title: "Encore bon" });
    const { results, missing } = await device.push();
    expect(results.map(({ status, reason }) => reason ?? status)).toEqual([
      "applied",
      "invalid_row:title",
      "constraint:todos_project_id_fkey",
      "unknown_row",
      ...Array<string>(2).fill("invalid_fields"),
      // A mention without its time.
      "invalid_row:conflictAt",
      ...Array<string>(2).fill("invalid_fields"),
      "applied",
    ]);
    expect(missing).toHaveLength(3);
    expect(await serverTodos(client)).toMatchObject([
      { id: good, title: "Encore bon", status: "open" },
    ]);
  });

  it("rejects a mutation it cannot even read", async () => {
    const id = newId();
    const { results } = await inTransaction(client, () =>
      processPush(client, { deviceId: device.id, mutations: [{ id }] }),
    );
    expect(results).toEqual([
      { id, status: "rejected", reason: "invalid_mutation" },
    ]);
  });

  it("gives back the project of a todo another device moved", async () => {
    const id = device.createTodo();
    await device.sync();
    const mac = new TestDevice(client);
    await mac.pull();
    const projectId = mac.createProject({ space: "perso" });
    mac.edit(id, { space: null, projectId });
    await mac.sync();
    device.edit(id, { note: "Hors ligne" });
    const { rows } = await device.push();
    expect(rows.todos).toMatchObject([{ id, projectId, note: "Hors ligne" }]);
    expect(rows.projects).toMatchObject([{ id: projectId, space: "perso" }]);
  });
});

describe("pull", () => {
  it("reads everything once, page by page", async () => {
    for (let index = 0; index < 7; index += 1) device.createTodo();
    await device.push();
    const seen: string[] = [];
    let cursor = 0;
    for (let hasMore = true; hasMore;) {
      const page = await readChanges(client, cursor, 3);
      seen.push(...(page.rows.todos ?? []).map(({ id }) => id));
      ({ cursor, hasMore } = page);
    }
    expect(new Set(seen).size).toBe(7);
    expect(seen).toHaveLength(7);
    expect(await readChanges(client, cursor)).toEqual({
      rows: {},
      cursor,
      hasMore: false,
    });
  });

  it("sends the project with its todos, even changed after them", async () => {
    const projectId = device.createProject({ space: "perso" });
    device.createTodo({ space: null, projectId });
    device.createTodo();
    device.update("projects", projectId, { name: "Renommé" });
    await device.push();
    const page = await readChanges(client, 0, 1);
    expect(page).toMatchObject({
      rows: {
        todos: [{ projectId }],
        projects: [{ id: projectId, name: "Renommé" }],
      },
      hasMore: true,
    });
    expect(page.rows.todos).toHaveLength(1);
    // Already received: not sent again with each of its todos.
    const last = await readChanges(client, 0, 10);
    const todoId = page.rows.todos![0]!.id;
    device.edit(todoId, { note: "Plus tard" });
    await device.push();
    expect((await readChanges(client, last.cursor)).rows.projects).toBe(
      undefined,
    );
  });

  it("misses no row when two writes overlap", async () => {
    const id = device.createTodo();
    const other = device.createTodo();
    await device.sync();
    const { rows } = await client.query("show search_path");
    const [slow, fast] = await Promise.all([connect(), connect()]);
    try {
      for (const connection of [slow, fast]) {
        await connection.query(`set search_path to ${rows[0].search_path}`);
      }
      const { cursor } = await readChanges(client, 0);
      // Not even through a push: the trigger holds for every writer.
      const rename = "update todos set title = $2 where id = $1";
      await slow.query("begin");
      await slow.query(rename, [id, "Lente"]);
      let isDone = false;
      const second = fast
        .query(rename, [other, "Rapide"])
        .then(() => (isDone = true));
      // The second writer waits for the first one to end.
      await expect
        .poll(async () => {
          const { rows: waiting } = await client.query(
            `select 1 from pg_locks where locktype = 'advisory'
             and objid = $1 and not granted`,
            [SYNC_LOCK],
          );
          return waiting.length;
        })
        .toBe(1);
      expect(isDone).toBe(false);
      const during = await readChanges(client, cursor);
      expect(during).toEqual({ rows: {}, cursor, hasMore: false });
      await slow.query("commit");
      await second;
      const after = await readChanges(client, during.cursor);
      expect(after.rows.todos?.map(({ title }) => title)).toEqual([
        "Lente",
        "Rapide",
      ]);
    } finally {
      await Promise.all([slow.end(), fast.end()]);
    }
  });
});
