/** « Reporter »: the dates offered, and how they are said. */
import { addDays, weekdayOf } from "@/lib/dates/civil-date";
import { formatDay } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";

export const tomorrowOf = (today: CivilDate): CivilDate => addDays(today, 1);

/** « Semaine prochaine » is next Monday. */
export const nextWeekOf = (today: CivilDate): CivilDate =>
  addDays(today, 8 - weekdayOf(today));

/** What the message says once done. `count`: how many todos really moved. */
export function postponedText(
  count: number,
  date: CivilDate | null,
  today: CivilDate,
): string {
  const many = count > 1;
  if (date === null) {
    return many ? `Date retirée de ${count} todos` : "Date retirée";
  }
  const day = formatDay(date, today, "compact");
  const target =
    date === today
      ? "à aujourd’hui"
      : date === tomorrowOf(today)
        ? `à demain, ${day}`
        : `au ${day}`;
  return many ? `${count} todos reportés ${target}` : `Reporté ${target}`;
}
