import { INBOX, TODAY, UPCOMING } from "@/components/app-shell/navigation";
import type { PlacedTodo } from "@/lib/local-db/reads";
import type { CivilDate } from "@/lib/model/civil-date";

/**
 * Where an open todo shows, by name: a screen, or its project when it has no
 * date. Null while its project has not reached this device.
 */
export function screenOf(
  { todo, space, project }: PlacedTodo,
  today: CivilDate,
): string | null {
  const dates = [todo.plannedOn, todo.dueOn].filter((date) => date !== null);
  if (dates.some((date) => date <= today)) return TODAY.label;
  if (dates.length > 0) return UPCOMING.label;
  if (project !== null) return project.name;
  return space === null ? null : INBOX.label;
}
