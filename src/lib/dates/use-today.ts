"use client";

import { useSyncExternalStore } from "react";

import type { CivilDate } from "@/lib/model/civil-date";

/** The current day on this device, in its time zone. */
export function localToday(now = new Date()): CivilDate {
  const [year, month, day] = [
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate(),
  ].map((part) => String(part).padStart(2, "0"));
  return `${year}-${month}-${day}`;
}

const readToday = () => localToday();

const CHECK_EVERY_MS = 30_000;

/**
 * A timer set for midnight would run late after a sleep of the computer, or in
 * a page left in the background: the day is read again often, and each time
 * the page comes back.
 */
function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", onChange);
  window.addEventListener("focus", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}

/**
 * The current day, renewed after midnight and when the application comes back
 * to the foreground. For what shows once the local database has answered: the
 * prerender has no day of its own.
 */
export function useToday(): CivilDate {
  return useSyncExternalStore(subscribe, readToday, readToday);
}
