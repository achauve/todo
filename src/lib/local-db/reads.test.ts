import { afterEach, beforeEach, expect, it } from "vitest";

import { newId } from "@/lib/model/ids";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { createLocalDb, type LocalDb } from "./db";
import { readDay, readInbox, readProject, readProjectList } from "./reads";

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

it("keeps in the inbox what has neither a date nor a project", async () => {
  const kept = sampleProject();
  const gone = sampleProject({ space: "perso", deletedAt: NOW });
  await db.projects.bulkAdd([kept, gone]);
  const rows: [string, Partial<Todo>][] = [
    ["alone", {}],
    ["done today", { status: "done", statusAt: NOW }],
    ["of a deleted project", { space: null, projectId: gone.id }],
    ["planned", { plannedOn: "2027-03-01" }],
    ["due", { dueOn: "2027-03-01" }],
    ["in a project", { space: null, projectId: kept.id }],
    ["of a project not received", { space: null, projectId: newId() }],
    ["waiting", { status: "waiting" }],
    ["done yesterday", { status: "done", statusAt: YESTERDAY }],
    ["deleted", { deletedAt: NOW }],
  ];
  await db.todos.bulkAdd(
    rows.map(([title, changes]) => sampleTodo({ title, ...changes })),
  );
  const inbox = await readInbox(db, DAY);
  expect(inbox.map(({ todo }) => todo.title).sort()).toEqual([
    "alone",
    "done today",
    "of a deleted project",
  ]);
});

it("reads a project with its todos in every state, and counts the open ones", async () => {
  const project = sampleProject({ name: "Travaux" });
  const archived = sampleProject({ name: "Ancien", archived: true });
  const gone = sampleProject({ name: "Supprimé", deletedAt: NOW });
  await db.projects.bulkAdd([project, archived, gone]);
  const inProject = { space: null, projectId: project.id };
  await db.todos.bulkAdd([
    sampleTodo({ title: "open", ...inProject }),
    sampleTodo({ title: "waiting", status: "waiting", ...inProject }),
    sampleTodo({ title: "done", status: "done", ...inProject }),
    sampleTodo({ title: "deleted", deletedAt: NOW, ...inProject }),
    sampleTodo({ title: "elsewhere" }),
  ]);
  const read = await readProject(db, project.id);
  expect(read?.todos.map(({ todo }) => todo.title).sort()).toEqual([
    "done",
    "open",
    "waiting",
  ]);
  expect(await readProject(db, gone.id)).toBeNull();
  expect(await readProject(db, newId())).toBeNull();
  expect(
    (await readProjectList(db)).map(({ project: { name }, openCount }) => [
      name,
      openCount,
    ]),
  ).toEqual([
    ["Ancien", 0],
    ["Travaux", 1],
  ]);
});
