import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { sampleProject, sampleTodo } from "@/lib/model/samples";
import { TABLE_NAMES, allColumns } from "@/lib/model/tables";

import { createLocalDb, type LocalDb } from "./db";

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
});
