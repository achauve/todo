import { addDays, mondayOf } from "@/lib/dates/civil-date";
import { localToday } from "@/lib/dates/use-today";
import { byPriority } from "@/features/todos/by-priority";
import type { PlacedTodo } from "@/lib/local-db/reads";
import type { CivilDate } from "@/lib/model/civil-date";

export interface WeekGroup {
  title: string;
  items: PlacedTodo[];
}

/** The day a todo was noted, on this device. */
export const notedOn = ({ todo }: PlacedTodo): CivilDate =>
  localToday(new Date(todo.notedAt));

/**
 * The groups of the inbox, by the week a todo was noted in, the last one
 * first. In a week, by priority, then the last one noted first. A done todo shows only while it is in `heldIds`: just ticked, it
 * keeps its place.
 */
export function groupByWeek(
  todos: readonly PlacedTodo[],
  today: CivilDate,
  heldIds: ReadonlySet<string>,
): WeekGroup[] {
  const thisWeek = mondayOf(today);
  const lastWeek = addDays(thisWeek, -7);
  const groups: WeekGroup[] = [
    { title: "Cette semaine", items: [] },
    { title: "La semaine dernière", items: [] },
    { title: "Plus ancien", items: [] },
  ];
  const listed = todos
    .filter(({ todo }) => todo.status !== "done" || heldIds.has(todo.id))
    .sort(
      (a, b) =>
        b.todo.notedAt.localeCompare(a.todo.notedAt) ||
        a.todo.id.localeCompare(b.todo.id),
    );
  for (const item of listed) {
    const day = notedOn(item);
    groups[day >= thisWeek ? 0 : day >= lastWeek ? 1 : 2]!.items.push(item);
  }
  return groups
    .filter(({ items }) => items.length > 0)
    .map((group) => ({ ...group, items: byPriority(group.items) }));
}
