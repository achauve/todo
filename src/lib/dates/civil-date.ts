/**
 * Computations on civil dates. The arithmetic goes through UTC only, so it
 * gives the same result in every time zone and across clock changes.
 */
import type { CivilDate } from "@/lib/model/civil-date";

const DAY_MS = 86_400_000;

function toParts(date: CivilDate): [year: number, month: number, day: number] {
  const [year, month, day] = date.split("-").map(Number);
  return [year, month, day];
}

function toTime(date: CivilDate): number {
  const [year, month, day] = toParts(date);
  return Date.UTC(year, month - 1, day);
}

/** The civil date of these numbers, or null if that day does not exist. */
export function civilDate(
  year: number,
  month: number,
  day: number,
): CivilDate | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? date.toISOString().slice(0, 10) : null;
}

export function addDays(date: CivilDate, days: number): CivilDate {
  return new Date(toTime(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Same day `months` later, or the last day of that month if it is shorter. */
export function addMonths(date: CivilDate, months: number): CivilDate {
  const [year, month, day] = toParts(date);
  // Day 0 of a month is the last day of the one before.
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}

/** 1 for Monday to 7 for Sunday. */
export function weekdayOf(date: CivilDate): number {
  return new Date(toTime(date)).getUTCDay() || 7;
}

/** How many days from one day to another. */
export const daysBetween = (from: CivilDate, to: CivilDate): number =>
  Math.round((toTime(to) - toTime(from)) / 86_400_000);

/** The first day of its week. */
export const mondayOf = (date: CivilDate): CivilDate =>
  addDays(date, 1 - weekdayOf(date));
