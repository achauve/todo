/** How the days are written, in French. */
import type { CivilDate } from "@/lib/model/civil-date";

import { addDays, weekdayOf } from "./civil-date";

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
 * - "compact": « ven. 15 » in the current month, « ven. 5 févr. » in another.
 */
export type DayStyle = "full" | "medium" | "compact";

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
    style === "full" ? weekday : `${weekday.slice(0, 3)}.`,
    day === 1 ? "1er" : String(day),
  ];
  if (!isCompact || date.slice(0, 7) !== today.slice(0, 7)) {
    words.push((isCompact ? SHORT_MONTHS : MONTHS)[month - 1]!);
  }
  if (date.slice(0, 4) !== today.slice(0, 4)) words.push(String(year));
  return words.join(" ");
}

/** « janvier 2027 ». */
export function formatMonth(month: string): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return `${MONTHS[number - 1]} ${year}`;
}

/** « aujourd’hui », « demain », or null for any other day. */
export function relativeDay(date: CivilDate, today: CivilDate): string | null {
  if (date === today) return "aujourd’hui";
  if (date === addDays(today, 1)) return "demain";
  return null;
}
