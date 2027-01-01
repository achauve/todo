import { byPriority } from "@/features/todos/by-priority";
import { addDays } from "@/lib/dates/civil-date";
import { formatDay, formatMonth } from "@/lib/dates/format";
import type { PlacedTodo } from "@/lib/local-db/reads";
import type { CivilDate } from "@/lib/model/civil-date";
import { capitalize } from "@/lib/utils";

/** Day by day until then, month by month after. */
const DAYS = 14;

export interface UpcomingGroup {
  /** The day `AAAA-MM-JJ`, or the month `AAAA-MM`. */
  key: string;
  isDay: boolean;
  title: string;
  items: PlacedTodo[];
}

function titleOf(key: string, isDay: boolean, today: CivilDate): string {
  if (isDay) {
    const day = formatDay(key, today);
    return key === addDays(today, 1) ? `Demain, ${day}` : capitalize(day);
  }
  const month = formatMonth(key, today);
  // The first days of this month may have their own groups.
  return key <= addDays(today, DAYS).slice(0, 7)
    ? `Plus tard en ${month}`
    : capitalize(month);
}

/**
 * The groups of « À venir ». A todo is at the day it is planned, and recalled
 * at the day it is due; a month holds it only once. Each group is by priority,
 * then by date. A done todo shows only
 * while it is in `heldIds`: just ticked, it keeps its place.
 */
export function groupUpcoming(
  todos: readonly PlacedTodo[],
  today: CivilDate,
  heldIds: ReadonlySet<string>,
): UpcomingGroup[] {
  const lastDay = addDays(today, DAYS);
  const entries = todos
    .filter(({ todo }) => todo.status !== "done" || heldIds.has(todo.id))
    .flatMap((item) =>
      [
        { date: item.todo.plannedOn, isReminder: false, item },
        { date: item.todo.dueOn, isReminder: true, item },
      ].flatMap(({ date, ...entry }) =>
        date !== null && date > today ? [{ date, ...entry }] : [],
      ),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(a.isReminder) - Number(b.isReminder) ||
        a.item.todo.notedAt.localeCompare(b.item.todo.notedAt) ||
        a.item.todo.id.localeCompare(b.item.todo.id),
    );

  const groups = new Map<string, UpcomingGroup>();
  for (const { date, item } of entries) {
    const isDay = date <= lastDay;
    const key = isDay ? date : date.slice(0, 7);
    let group = groups.get(key);
    if (group === undefined) {
      group = { key, isDay, title: titleOf(key, isDay, today), items: [] };
      groups.set(key, group);
    }
    if (!group.items.includes(item)) group.items.push(item);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    items: byPriority(group.items),
  }));
}
