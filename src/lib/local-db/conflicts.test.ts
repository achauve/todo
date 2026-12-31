import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it } from "vitest";

import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Project, Todo } from "@/lib/model/schema";
import { newId } from "@/lib/model/ids";

import {
  readConflicts,
  sortConflict,
  undoChoice,
  type Choice,
} from "./conflicts";
import { createLocalDb, type LocalDb } from "./db";
import { openDevice } from "./device";
import { readInbox, readProject, readProjectList, readTodo } from "./reads";
import { listProjects } from "./use-projects";

const DAY = "2027-01-14";
let db: LocalDb;

beforeEach(async () => {
  db = createLocalDb(`conflicts-${newId()}`);
  await openDevice(db, "camille@example.test");
});
afterEach(() => db.delete());

const setAside = (
  conflictOf: string,
  conflictAt = "2027-01-13T17:05:00.000Z",
) => ({ conflictOf, conflictKind: "edit", conflictAt }) as const;
const DELETED = {
  conflictKind: "delete",
  conflictAt: "2027-01-12T10:20:00.000Z",
} as const;
const NO_MENTION = { conflictOf: null, conflictKind: null, conflictAt: null };

async function add({
  projects = [],
  todos = [],
}: {
  projects?: Project[];
  todos?: Todo[];
}) {
  await db.projects.bulkAdd(projects);
  await db.todos.bulkAdd(todos);
}

/** Makes the choice, checks that « Annuler » gives every row back. */
async function choose(choice: Choice) {
  const all = async () => [
    await db.todos.toArray(),
    await db.projects.toArray(),
  ];
  const before = await all();
  const [conflict] = await readConflicts(db);
  await undoChoice(db, await sortConflict(db, conflict!, choice));
  expect(await all()).toEqual(before);
  await sortConflict(db, conflict!, choice);
  expect(await readConflicts(db)).toEqual([]);
}

it("shows the version set aside in the conflicts, and in no list", async () => {
  const project = sampleProject({ name: "Vacances" });
  const otherName = sampleProject({
    name: "Vacances d’été",
    ...setAside(project.id),
  });
  const todo = sampleTodo({ title: "En place" });
  const copy = sampleTodo({
    title: "De côté",
    ...setAside(todo.id, "2027-01-14T08:00:00.000Z"),
  });
  await add({ projects: [project, otherName], todos: [todo, copy] });

  expect(
    (await readConflicts(db)).map(({ table, inPlace, setAside: others }) => [
      table,
      inPlace?.row.id,
      others.map(({ row }) => row.id),
    ]),
  ).toEqual([
    ["todos", todo.id, [copy.id]],
    ["projects", project.id, [otherName.id]],
  ]);
  expect((await readInbox(db, DAY)).map((item) => item.todo.id)).toEqual([
    todo.id,
  ]);
  expect(await readTodo(db, copy.id)).toBeNull();
  expect(await readProject(db, otherName.id)).toBeNull();
  expect((await readProjectList(db)).map((item) => item.project.id)).toEqual([
    project.id,
  ]);
  const all = await db.projects.toArray();
  expect(listProjects(new Map(all.map((row) => [row.id, row])))).toEqual([
    project,
  ]);
});

it("makes one conflict of a version set aside twice", async () => {
  const todo = sampleTodo();
  const first = sampleTodo(setAside(todo.id));
  const second = sampleTodo(setAside(first.id, "2027-01-14T08:00:00.000Z"));
  await add({ todos: [todo, first, second] });
  const conflicts = await readConflicts(db);
  expect(conflicts).toHaveLength(1);
  expect(conflicts[0]!.setAside.map(({ row }) => row.id)).toEqual([
    second.id,
    first.id,
  ]);
  await choose({ keepId: first.id });
});

it("keeps the version in place", async () => {
  const todo = sampleTodo({ title: "En place" });
  const copy = sampleTodo({ title: "De côté", ...setAside(todo.id) });
  await add({ todos: [todo, copy] });
  await choose({ keepId: todo.id });
  expect(await db.todos.get(todo.id)).toEqual(todo);
  expect((await db.todos.get(copy.id))?.deletedAt).not.toBeNull();
});

it("puts the version set aside in place, with the status there is", async () => {
  const todo = sampleTodo({ title: "En place", status: "done" });
  const copy = sampleTodo({
    title: "De côté",
    note: "Le gris clair",
    plannedOn: DAY,
    space: "perso",
    ...setAside(todo.id),
  });
  await add({ todos: [todo, copy] });
  await choose({ keepId: copy.id });
  expect(await db.todos.get(todo.id)).toMatchObject({
    title: "De côté",
    note: "Le gris clair",
    plannedOn: DAY,
    space: "perso",
    status: "done",
  });
  expect((await db.todos.get(copy.id))?.deletedAt).not.toBeNull();
});

it("keeps the todos of a project that takes its other name", async () => {
  const project = sampleProject({ name: "Vacances" });
  const copy = sampleProject({ name: "Été", ...setAside(project.id) });
  const todo = sampleTodo({ space: null, projectId: project.id });
  await add({ projects: [project, copy], todos: [todo] });
  await choose({ keepId: copy.id });
  const read = await readProject(db, project.id);
  expect(read?.project.name).toBe("Été");
  expect(read?.todos).toHaveLength(1);
});

it("makes two ordinary todos of both versions", async () => {
  const todo = sampleTodo();
  const copy = sampleTodo(setAside(todo.id));
  await add({ todos: [todo, copy] });
  await choose("all");
  expect(await db.todos.get(copy.id)).toEqual({ ...copy, ...NO_MENTION });
  expect(await readInbox(db, DAY)).toHaveLength(2);
});

it("keeps or deletes what was deleted on one side", async () => {
  const kept = sampleTodo(DELETED);
  await add({ todos: [kept] });
  await choose({ keepId: kept.id });
  expect(await db.todos.get(kept.id)).toEqual({ ...kept, ...NO_MENTION });

  const gone = sampleTodo(DELETED);
  await add({ todos: [gone] });
  await choose("none");
  expect((await db.todos.get(gone.id))?.deletedAt).not.toBeNull();
});

it("still shows a version whose original was deleted since", async () => {
  const todo = sampleTodo({ deletedAt: "2027-01-14T08:00:00.000Z" });
  const copy = sampleTodo(setAside(todo.id));
  await add({ todos: [todo, copy] });
  expect(await readConflicts(db)).toMatchObject([
    { inPlace: null, setAside: [{ row: { id: copy.id } }] },
  ]);
  await choose({ keepId: copy.id });
  expect(await db.todos.get(copy.id)).toEqual({ ...copy, ...NO_MENTION });
});
