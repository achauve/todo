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

/**
 * Whether a todo has neither a date nor a project. One whose project was
 * deleted is here again; one whose project has not reached this device yet is
 * not.
 */
const isInInbox = ({ todo, space, project }: PlacedTodo) =>
  todo.plannedOn === null &&
  todo.dueOn === null &&
  space !== null &&
  project === null;

/** Done during the day: a row just ticked is still on its screen. */
const isDoneOn = ({ status, statusAt }: Todo, day: CivilDate) =>
  status === "done" && localToday(new Date(statusAt)) === day;

const doneOn = (db: LocalDb, day: CivilDate) =>
  db.todos
    .where("status")
    .equals("done")
    .filter((todo) => isDoneOn(todo, day));

/** The todos that the navigation counts, screen by screen. */
export interface CountedTodos {
  today: PlacedTodo[];
  inbox: PlacedTodo[];
  waiting: PlacedTodo[];
}

export async function readCounted(
  db: LocalDb,
  day: CivilDate,
): Promise<CountedTodos> {
  const todos = await readPlaced(db, () =>
    db.todos.where("status").anyOf("open", "waiting").toArray(),
  );
  return {
    today: todos.filter(
      ({ todo: { status, plannedOn, dueOn } }) =>
        status === "open" &&
        [plannedOn, dueOn].some((date) => date !== null && date <= day),
    ),
    inbox: todos.filter(
      (item) => item.todo.status === "open" && isInInbox(item),
    ),
    waiting: todos.filter(({ todo }) => todo.status === "waiting"),
  };
}

/**
 * What is planned or due after `day`: the open todos, and those done during
 * it, whose rows may still be on the screen.
 */
export function readUpcoming(
  db: LocalDb,
  day: CivilDate,
): Promise<PlacedTodo[]> {
  return readPlaced(db, async () => {
    const [planned, due] = await Promise.all([
      db.todos.where("plannedOn").above(day).toArray(),
      db.todos.where("dueOn").above(day).toArray(),
    ]);
    const rows = [...planned, ...due].filter(
      (todo) => todo.status === "open" || isDoneOn(todo, day),
    );
    return [...new Map(rows.map((row) => [row.id, row])).values()];
  });
}

/** Everything that is done. */
export function readDone(db: LocalDb): Promise<PlacedTodo[]> {
  return readPlaced(db, () =>
    db.todos.where("status").equals("done").toArray(),
  );
}

/** Every todo, done or not, for the search. */
export function readAll(db: LocalDb): Promise<PlacedTodo[]> {
  return readPlaced(db, () => db.todos.toArray());
}

/** The todos that depend on someone else. */
export function readWaiting(db: LocalDb): Promise<PlacedTodo[]> {
  return readPlaced(db, () =>
    db.todos.where("status").equals("waiting").toArray(),
  );
}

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

/** The open todos of the inbox, and those done during the day. */
export async function readInbox(
  db: LocalDb,
  day: CivilDate,
): Promise<PlacedTodo[]> {
  const todos = await readPlaced(db, async () => {
    const [open, done] = await Promise.all([
      db.todos.where("status").equals("open").toArray(),
      doneOn(db, day).toArray(),
    ]);
    return [...open, ...done];
  });
  return todos.filter(isInInbox);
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

const names = new Intl.Collator("fr", { numeric: true });

/** The order of the projects: « Projet 2 » comes before « Projet 10 ». */
export const byName = (a: Project, b: Project): number =>
  names.compare(a.name, b.name);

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
      .sort(byName)
      .map((project) => ({ project, openCount: counts.get(project.id) ?? 0 }));
  });
}
