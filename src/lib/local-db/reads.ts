/**
 * What the screens read, for `useLiveQuery`. Deleted rows and the versions set
 * aside by a conflict (./conflicts) are left out, and
 * every todo comes with its place (`placeOf`): a screen never reads
 * `todo.space` nor `todo.projectId`.
 */
import { localToday } from "@/lib/dates/use-today";
import type { CivilDate } from "@/lib/model/civil-date";
import { placeOf, type Place } from "@/lib/model/place";
import type { Project, Todo } from "@/lib/model/schema";
import { isSetAside } from "@/lib/model/set-aside";

import type { LocalDb } from "./db";

/** A todo and where it is. */
export interface PlacedTodo extends Place {
  todo: Todo;
}

/** Neither deleted nor set aside by a conflict. */
export const isListed = (row: Todo | Project): boolean =>
  row.deletedAt === null && !isSetAside(row);

/** Every project by identifier, without exception: `placeOf` needs them. */
export async function readProjects(
  db: LocalDb,
): Promise<ReadonlyMap<string, Project>> {
  return new Map((await db.projects.toArray()).map((row) => [row.id, row]));
}

/** The todos that `read` gives, but those the lists leave out, with their places. */
export function readPlaced(
  db: LocalDb,
  read: () => Promise<Todo[]>,
): Promise<PlacedTodo[]> {
  // One transaction: a todo never comes without its project.
  return db.transaction("r", db.todos, db.projects, async () => {
    const todos = await read();
    const projects = await readProjects(db);
    return todos
      .filter(isListed)
      .map((todo) => ({ todo, ...placeOf(todo, projects) }));
  });
}

/** One todo and where it is; null when it is deleted, or never was. */
export async function readTodo(
  db: LocalDb,
  id: string,
): Promise<PlacedTodo | null> {
  const [item] = await readPlaced(db, () =>
    db.todos.where("id").equals(id).toArray(),
  );
  return item ?? null;
}

/** Done during the day: a row just ticked is still on its screen. */
const doneOn = (db: LocalDb, day: CivilDate) =>
  db.todos
    .where("status")
    .equals("done")
    .filter(({ statusAt }) => localToday(new Date(statusAt)) === day);

/**
 * What the screen of the day shows: the open todos planned or due by then,
 * and those done during the day.
 */
export function readDay(db: LocalDb, day: CivilDate): Promise<PlacedTodo[]> {
  return readPlaced(db, async () => {
    const [planned, due, done] = await Promise.all([
      db.todos.where("plannedOn").belowOrEqual(day).toArray(),
      db.todos.where("dueOn").belowOrEqual(day).toArray(),
      doneOn(db, day).toArray(),
    ]);
    const open = [...planned, ...due].filter(({ status }) => status === "open");
    return [
      ...new Map([...open, ...done].map((row) => [row.id, row])).values(),
    ];
  });
}

/**
 * What has neither a date nor a project: the open todos, and those done during
 * the day. One whose project was deleted comes back here; one whose project
 * has not reached this device yet does not.
 */
export async function readInbox(
  db: LocalDb,
  day: CivilDate,
): Promise<PlacedTodo[]> {
  const todos = await readPlaced(db, async () => {
    const [open, done] = await Promise.all([
      db.todos.where("status").equals("open").toArray(),
      doneOn(db, day).toArray(),
    ]);
    return [...open, ...done].filter(
      ({ plannedOn, dueOn }) => plannedOn === null && dueOn === null,
    );
  });
  return todos.filter(
    ({ space, project }) => space !== null && project === null,
  );
}

/** One project, and its todos in every state; null when it is deleted. */
export async function readProject(
  db: LocalDb,
  id: string,
): Promise<{ project: Project; todos: PlacedTodo[] } | null> {
  return db.transaction("r", db.todos, db.projects, async () => {
    const project = await db.projects.get(id);
    if (project === undefined || !isListed(project)) return null;
    const todos = await readPlaced(db, () =>
      db.todos.where("projectId").equals(id).toArray(),
    );
    return { project, todos };
  });
}

export interface ListedProject {
  project: Project;
  /** Those to do, the ones on hold left out. */
  openCount: number;
}

/** Every project by name, archived ones included. */
export async function readProjectList(db: LocalDb): Promise<ListedProject[]> {
  return db.transaction("r", db.todos, db.projects, async () => {
    const projects = await db.projects.toArray();
    const counts = new Map<string, number>();
    await db.todos
      .where("status")
      .equals("open")
      .each((todo) => {
        const { projectId } = todo;
        if (projectId === null || !isListed(todo)) return;
        counts.set(projectId, (counts.get(projectId) ?? 0) + 1);
      });
    return projects
      .filter(isListed)
      .sort((a, b) => a.name.localeCompare(b.name, "fr"))
      .map((project) => ({ project, openCount: counts.get(project.id) ?? 0 }));
  });
}
