import { afterEach, beforeEach, expect, it } from "vitest";

import { newId } from "@/lib/model/ids";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { createLocalDb, type LocalDb } from "./db";
import { readDay } from "./reads";

const DAY = "2027-01-14";
const NOW = new Date(2027, 0, 14, 9).toISOString();
const YESTERDAY = new Date(2027, 0, 13, 23, 50).toISOString();

let db: LocalDb;
beforeEach(() => {
  db = createLocalDb(`reads-${newId()}`);
});
afterEach(() => db.delete());

const titles = async () =>
  (await readDay(db, DAY)).map(({ todo }) => todo.title).sort();

it("reads what is planned or due by the day, and done during it", async () => {
  const rows: [string, Partial<Todo>][] = [
    ["planned", { plannedOn: DAY }],
    ["planned before", { plannedOn: "2026-12-30" }],
    ["due", { dueOn: DAY, plannedOn: "2027-02-01" }],
    ["both", { dueOn: DAY, plannedOn: DAY }],
    ["done today", { status: "done", statusAt: NOW }],
    ["planned later", { plannedOn: "2027-01-15" }],
    ["without a date", {}],
    ["waiting", { plannedOn: DAY, status: "waiting" }],
    ["done yesterday", { plannedOn: DAY, status: "done", statusAt: YESTERDAY }],
    ["deleted", { plannedOn: DAY, deletedAt: NOW }],
  ];
  await db.todos.bulkAdd(
    rows.map(([title, changes]) => sampleTodo({ title, ...changes })),
  );
  expect(await titles()).toEqual([
    "both",
    "done today",
    "due",
    "planned",
    "planned before",
  ]);
});

it("gives the place, a deleted project keeping only its space", async () => {
  const kept = sampleProject({ name: "Travaux", space: "perso" });
  const gone = sampleProject({ space: "pro", deletedAt: NOW });
  await db.projects.bulkAdd([kept, gone]);
  await db.todos.bulkAdd(
    [kept, gone].map(({ id }) =>
      sampleTodo({ space: null, projectId: id, plannedOn: DAY }),
    ),
  );
  const places = await readDay(db, DAY);
  expect(places).toHaveLength(2);
  expect(places).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ space: "perso", project: kept }),
      expect.objectContaining({ space: "pro", project: null }),
    ]),
  );
});
