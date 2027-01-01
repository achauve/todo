import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";
import { TABLE_NAMES, allColumns, dexieStores } from "@/lib/model/tables";

import { createLocalDb, type LocalDb } from "./db";
import { openDevice } from "./device";
import { updateTodo } from "./gestures";
import { MUTATION_STORE } from "./mutations";

let db: LocalDb;

beforeEach(() => {
  db = createLocalDb("todo-test");
});

afterEach(async () => {
  await db.delete();
});

describe("local database", () => {
  it("has the tables and the indexes of the catalogue", async () => {
    await db.open();
    expect(db.tables.map(({ name }) => name).sort()).toEqual(
      [...TABLE_NAMES, "meta", "mutations"].sort(),
    );
    for (const table of TABLE_NAMES) {
      const { primKey, indexes } = db.table(table).schema;
      expect(primKey).toMatchObject({ name: "id", auto: false });
      expect(indexes.map(({ name }) => name).sort()).toEqual(
        Object.entries(allColumns(table))
          .filter(([, column]) => column.indexed)
          .map(([name]) => name)
          .sort(),
      );
    }
  });

  it("gives the rows back as they were, once opened again", async () => {
    const project = sampleProject();
    const todo = sampleTodo({
      space: null,
      projectId: project.id,
      plannedOn: "2027-01-04",
      note: "Voir https://example.test",
    });
    await db.projects.add(project);
    await db.todos.add(todo);
    db.close();

    db = createLocalDb("todo-test");
    expect(await db.projects.toArray()).toEqual([project]);
    expect(await db.todos.where("projectId").equals(project.id).toArray()) //
      .toEqual([todo]);
  });

  it("finds the planned todos of a range of days, in order", async () => {
    const days = ["2027-01-10", "2026-12-31", "2027-01-02", null];
    await db.todos.bulkAdd(days.map((plannedOn) => sampleTodo({ plannedOn })));
    const found = await db.todos
      .where("plannedOn")
      .belowOrEqual("2027-01-02")
      .toArray();
    expect(found.map(({ plannedOn }) => plannedOn)).toEqual([
      "2026-12-31",
      "2027-01-02",
    ]);
  });

  it("gives a priority to what was there before it, the queue included", async () => {
    const todo: Partial<Todo> = sampleTodo({ note: "Le matin" });
    delete todo.priority;
    const old = new Dexie("todo-test");
    old.version(1).stores({
      ...dexieStores(),
      mutations: MUTATION_STORE,
      meta: "key",
    });
    await old.table("todos").add(todo);
    const create = { id: "1", rowId: todo.id, table: "todos", type: "create" };
    const update = { ...create, id: "2", type: "update" };
    await old.table("mutations").bulkAdd([
      { ...create, fields: { title: todo.title } },
      { ...update, fields: { note: todo.note } },
    ]);
    old.close();

    expect(await db.todos.toArray()).toEqual([{ ...todo, priority: null }]);
    expect((await db.mutations.toArray()).map(({ fields }) => fields)).toEqual([
      { title: todo.title, priority: null },
      { note: todo.note },
    ]);
    await openDevice(db, "camille@example.test");
    await updateTodo(db, todo.id!, { priority: "P0" });
    expect(await db.todos.get(todo.id!)).toMatchObject({ priority: "P0" });
  });
});
