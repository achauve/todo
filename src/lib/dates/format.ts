/** How the days are written, in French. */
import type { CivilDate } from "@/lib/model/civil-date";

import {
  addDays,
  addMonths,
  daysBetween,
  mondayOf,
  weekdayOf,
} from "./civil-date";

const WEEKDAYS = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
];
const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const SHORT_MONTHS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/**
 * - "full": « vendredi 15 janvier »;
 * - "medium": « ven. 15 janvier »;
 * - "date": « 15 janvier »;
 * - "compact": « ven. 15 » in the current month, « ven. 5 févr. » in another.
 */
export type DayStyle = "full" | "medium" | "date" | "compact";

/** A day in words, with its year when it is not the current one. */
export function formatDay(
  date: CivilDate,
  today: CivilDate,
  style: DayStyle = "full",
): string {
  const [year, month, day] = date.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const isCompact = style === "compact";
  const weekday = WEEKDAYS[weekdayOf(date) - 1]!;
  const words = [
    ...(style === "date"
      ? []
      : [style === "full" ? weekday : `${weekday.slice(0, 3)}.`]),
    day === 1 ? "1er" : String(day),
  ];
  if (!isCompact || date.slice(0, 7) !== today.slice(0, 7)) {
    words.push((isCompact ? SHORT_MONTHS : MONTHS)[month - 1]!);
  }
  if (date.slice(0, 4) !== today.slice(0, 4)) words.push(String(year));
  return words.join(" ");
}

/**
 * A day gone by: « aujourd’hui », « hier », « mar. 12 » since the Monday of last
 * week, then « 29 déc. ». The year shows once it could be mistaken, or from
 * the first of January on with `hasYear`.
 */
export function formatPastDay(
  date: CivilDate,
  today: CivilDate,
  { hasYear = false }: { hasYear?: boolean } = {},
): string {
  if (date === today) return "aujourd’hui";
  if (date === addDays(today, -1)) return "hier";
  const [year, month, day] = date.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const words = [day === 1 ? "1er" : String(day)];
  const isRecent = date >= addDays(mondayOf(today), -7);
  if (isRecent) {
    words.unshift(`${WEEKDAYS[weekdayOf(date) - 1]!.slice(0, 3)}.`);
  }
  if (!isRecent || date.slice(0, 7) !== today.slice(0, 7)) {
    words.push(SHORT_MONTHS[month - 1]!);
  }
  if (
    date <= addMonths(today, -12) ||
    (hasYear && !isRecent && date.slice(0, 4) !== today.slice(0, 4))
  ) {
    words.push(String(year));
  }
  return words.join(" ");
}

/**
 * For how long something lasts: « aujourd’hui », « 23 jours », « 6 semaines »
 * from four weeks on, « 2 mois » from two months on.
 */
export function formatSince(date: CivilDate, today: CivilDate): string {
  const days = daysBetween(date, today);
  if (days <= 0) return "aujourd’hui";
  if (days < 28) return `${days} ${days > 1 ? "jours" : "jour"}`;
  let months = 1;
  while (addMonths(date, months + 1) <= today) months++;
  return months > 1 ? `${months} mois` : `${Math.floor(days / 7)} semaines`;
}

/** « janvier 2027 », or « janvier » alone when `today` is in the same year. */
export function formatMonth(month: string, today?: CivilDate): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const name = MONTHS[number - 1]!;
  return today?.startsWith(`${month.slice(0, 4)}-`) ? name : `${name} ${year}`;
}

/** « aujourd’hui », « demain », or null for any other day. */
export function relativeDay(date: CivilDate, today: CivilDate): string | null {
  if (date === today) return "aujourd’hui";
  if (date === addDays(today, 1)) return "demain";
  return null;
}
