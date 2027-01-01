import type { CivilDate } from "@/lib/model/civil-date";
import type { PlacedTodo } from "@/lib/local-db/reads";

import { byPriority } from "./by-priority";

export interface DayGroups {
  late: PlacedTodo[];
  today: PlacedTodo[];
  done: PlacedTodo[];
}

/** The oldest of the dates of a todo that are over, if any. */
function lateSince(
  { todo }: PlacedTodo,
  today: CivilDate,
): CivilDate | undefined {
  return [todo.plannedOn, todo.dueOn]
    .filter((date) => date !== null)
    .filter((date) => date < today)
    .sort()[0];
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** After every date: a todo without a due date comes last. */
const NO_DATE = "9999-99-99";

/**
 * The groups of the screen of the day. Late, by priority, then the oldest
 * first; the day, by priority, then the nearest due date first; done, the last
 * one first. A todo in `heldIds` was just ticked, and keeps its place.
 */
export function groupDay(
  todos: readonly PlacedTodo[],
  today: CivilDate,
  heldIds: ReadonlySet<string>,
): DayGroups {
  const byNotedAt = (a: PlacedTodo, b: PlacedTodo) =>
    compare(a.todo.notedAt, b.todo.notedAt) || compare(a.todo.id, b.todo.id);
  const isListed = ({ todo }: PlacedTodo) =>
    todo.status !== "done" || heldIds.has(todo.id);

  const listed = todos.filter(isListed);
  return {
    late: byPriority(
      listed
        .filter((item) => lateSince(item, today) !== undefined)
        .sort(
          (a, b) =>
            compare(lateSince(a, today)!, lateSince(b, today)!) ||
            byNotedAt(a, b),
        ),
    ),
    today: byPriority(
      listed
        .filter((item) => lateSince(item, today) === undefined)
        .sort(
          (a, b) =>
            compare(a.todo.dueOn ?? NO_DATE, b.todo.dueOn ?? NO_DATE) ||
            byNotedAt(a, b),
        ),
    ),
    done: todos
      .filter((item) => !isListed(item))
      .sort((a, b) => compare(b.todo.statusAt, a.todo.statusAt)),
  };
}

/** Those still to do: a ticked todo that keeps its place does not count. */
export const countOpen = (todos: readonly PlacedTodo[]): number =>
  todos.filter(({ todo }) => todo.status !== "done").length;

/** Those still to do whose day, or due date, is over. */
export const countLate = (
  todos: readonly PlacedTodo[],
  today: CivilDate,
): number =>
  countOpen(todos.filter((item) => lateSince(item, today) !== undefined));

/** The nearest day after `today` that has a todo, and the first one noted. */
export function firstUpcoming(
  todos: readonly PlacedTodo[],
  today: CivilDate,
): { date: CivilDate; item: PlacedTodo } | undefined {
  return todos
    .filter(({ todo }) => todo.status === "open")
    .flatMap((item) =>
      [item.todo.plannedOn, item.todo.dueOn]
        .filter((date) => date !== null)
        .filter((date) => date > today)
        .map((date) => ({ date, item })),
    )
    .sort(
      (a, b) =>
        compare(a.date, b.date) ||
        compare(a.item.todo.notedAt, b.item.todo.notedAt) ||
        compare(a.item.todo.id, b.item.todo.id),
    )[0];
}
