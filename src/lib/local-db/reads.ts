/**
 * What the screens read, for `useLiveQuery`. Deleted rows are left out, and
 * every todo comes with its place (`placeOf`): a screen never reads
 * `todo.space` nor `todo.projectId`.
 */
import { localToday } from "@/lib/dates/use-today";
import type { CivilDate } from "@/lib/model/civil-date";
import { placeOf, type Place } from "@/lib/model/place";
import type { Project, Todo } from "@/lib/model/schema";

import type { LocalDb } from "./db";

/** A todo and where it is. */
export interface PlacedTodo extends Place {
  todo: Todo;
}

/** Every project by identifier, deleted ones included: `placeOf` needs them. */
export async function readProjects(
  db: LocalDb,
): Promise<ReadonlyMap<string, Project>> {
  return new Map((await db.projects.toArray()).map((row) => [row.id, row]));
}

/** The todos that `read` gives, but the deleted ones, with their places. */
export function readPlaced(
  db: LocalDb,
  read: () => Promise<Todo[]>,
): Promise<PlacedTodo[]> {
  // One transaction: a todo never comes without its project.
  return db.transaction("r", db.todos, db.projects, async () => {
    const todos = await read();
    const projects = await readProjects(db);
    return todos
      .filter(({ deletedAt }) => deletedAt === null)
      .map((todo) => ({ todo, ...placeOf(todo, projects) }));
  });
}

/** An open todo with no date and no project: it is in the inbox. */
const isInInbox = ({ todo, project }: PlacedTodo) =>
  todo.status === "open" &&
  todo.plannedOn === null &&
  todo.dueOn === null &&
  project === null;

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
    inbox: todos.filter(isInInbox),
    waiting: todos.filter(({ todo }) => todo.status === "waiting"),
  };
}

/** The open todos planned or due after `day`. */
export function readUpcoming(
  db: LocalDb,
  day: CivilDate,
): Promise<PlacedTodo[]> {
  return readPlaced(db, async () => {
    const [planned, due] = await Promise.all([
      db.todos.where("plannedOn").above(day).toArray(),
      db.todos.where("dueOn").above(day).toArray(),
    ]);
    const open = [...planned, ...due].filter(({ status }) => status === "open");
    return [...new Map(open.map((row) => [row.id, row])).values()];
  });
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
      db.todos
        .where("status")
        .equals("done")
        .filter(({ statusAt }) => localToday(new Date(statusAt)) === day)
        .toArray(),
    ]);
    const open = [...planned, ...due].filter(({ status }) => status === "open");
    return [
      ...new Map([...open, ...done].map((row) => [row.id, row])).values(),
    ];
  });
}
