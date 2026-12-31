import { addDays } from "@/lib/dates/civil-date";
import { formatDay, formatMonth } from "@/lib/dates/format";
import { localToday } from "@/lib/dates/use-today";
import type { PlacedTodo } from "@/lib/local-db/reads";
import type { CivilDate } from "@/lib/model/civil-date";
import { capitalize } from "@/lib/utils";

/** Day by day for the last seven days, month by month before. */
const DAYS = 7;

export interface DoneGroup {
  /** The day `AAAA-MM-JJ`, or the month `AAAA-MM`. */
  key: string;
  isDay: boolean;
  title: string;
  items: PlacedTodo[];
}

/** The day a done todo was done. */
export const doneDay = ({ todo }: PlacedTodo): CivilDate =>
  localToday(new Date(todo.statusAt));

function titleOf(key: string, isDay: boolean, today: CivilDate): string {
  if (isDay) {
    if (key === today) return "Aujourd’hui";
    const day = formatDay(key, today);
    return key === addDays(today, -1) ? `Hier, ${day}` : capitalize(day);
  }
  const month = formatMonth(key, today);
  // The last days of this month may have their own groups.
  return key >= addDays(today, 1 - DAYS).slice(0, 7)
    ? `Plus tôt en ${month}`
    : capitalize(month);
}

/** The latest first. */
export const sortDone = (todos: readonly PlacedTodo[]): PlacedTodo[] =>
  todos.toSorted(
    (a, b) =>
      b.todo.statusAt.localeCompare(a.todo.statusAt) ||
      a.todo.id.localeCompare(b.todo.id),
  );

/** The groups of « Terminés », from todos sorted by `sortDone`. */
export function groupDone(
  todos: readonly PlacedTodo[],
  today: CivilDate,
): DoneGroup[] {
  const groups = new Map<string, DoneGroup>();
  for (const item of todos) {
    const done = doneDay(item);
    // The clock of another device may be ahead.
    const day = done > today ? today : done;
    const isDay = day > addDays(today, -DAYS);
    const key = isDay ? day : day.slice(0, 7);
    let group = groups.get(key);
    if (group === undefined) {
      group = { key, isDay, title: titleOf(key, isDay, today), items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
}
