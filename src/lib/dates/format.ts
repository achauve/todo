/** Civil dates in French, as the screens write them. */
import type { CivilDate } from "@/lib/model/civil-date";

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });

const FORMATS = {
  short: {
    weekday: formatter({ weekday: "short" }),
    month: formatter({ month: "short" }),
  },
  long: {
    weekday: formatter({ weekday: "long" }),
    month: formatter({ month: "long" }),
  },
};
const MONTH = formatter({ month: "long", year: "numeric" });

const toDate = (date: CivilDate) => new Date(`${date}T00:00:00.000Z`);

function dayNumber(date: CivilDate): string {
  const day = Number(date.slice(8));
  return day === 1 ? "1er" : String(day);
}

/** The year is said only when it is not the current one. */
const yearSuffix = (date: CivilDate, today: CivilDate) =>
  date.slice(0, 4) === today.slice(0, 4) ? "" : ` ${Number(date.slice(0, 4))}`;

/** « ven. 15 », « ven. 5 févr. » in another month, with the year in another. */
export function formatShortDay(date: CivilDate, today: CivilDate): string {
  const { weekday, month } = FORMATS.short;
  const day = `${weekday.format(toDate(date))} ${dayNumber(date)}`;
  if (date.slice(0, 7) === today.slice(0, 7)) return day;
  return `${day} ${month.format(toDate(date))}${yearSuffix(date, today)}`;
}

/** « vendredi 15 janvier », with the year when it is not the current one. */
export function formatLongDay(date: CivilDate, today: CivilDate): string {
  const { weekday, month } = FORMATS.long;
  const value = toDate(date);
  return `${weekday.format(value)} ${dayNumber(date)} ${month.format(value)}${yearSuffix(date, today)}`;
}

/** « janvier 2027 », for the month of a date. */
export const formatMonth = (date: CivilDate): string =>
  MONTH.format(toDate(date));
