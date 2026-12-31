/** « Reporter »: the dates offered, and how they are said. */
import { addDays, weekdayOf } from "@/lib/dates/civil-date";
import { formatDay, relativeDay } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Todo } from "@/lib/model/schema";

export const tomorrowOf = (today: CivilDate): CivilDate => addDays(today, 1);

/** « Semaine prochaine » is next Monday. */
export const nextWeekOf = (today: CivilDate): CivilDate =>
  addDays(today, 8 - weekdayOf(today));

/**
 * What the message says once done, for the todos that really moved. A first
 * date, or an earlier one, is no postponement: the todo is « prévu ».
 */
export function postponedText(
  before: readonly Pick<Todo, "plannedOn">[],
  date: CivilDate | null,
  today: CivilDate,
): string {
  const count = before.length;
  const many = count > 1;
  if (date === null) {
    return many ? `Date retirée de ${count} todos` : "Date retirée";
  }
  const day = formatDay(date, today, "compact");
  if (before.every(({ plannedOn }) => plannedOn === null || plannedOn > date)) {
    const relative = relativeDay(date, today);
    const target =
      date === today || relative === null
        ? (relative ?? day)
        : `${relative}, ${day}`;
    return many ? `${count} todos prévus ${target}` : `Prévu ${target}`;
  }
  const target =
    date === today
      ? "à aujourd’hui"
      : date === tomorrowOf(today)
        ? `à demain, ${day}`
        : `au ${day}`;
  return many ? `${count} todos reportés ${target}` : `Reporté ${target}`;
}
