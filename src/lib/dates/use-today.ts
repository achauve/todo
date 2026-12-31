"use client";

import { useSyncExternalStore } from "react";

import type { CivilDate } from "@/lib/model/civil-date";

/** The day of an instant, where the device is. */
export function localDay(instant: Date): CivilDate {
  const pad = (value: number, length: number) =>
    String(value).padStart(length, "0");
  return [
    pad(instant.getFullYear(), 4),
    pad(instant.getMonth() + 1, 2),
    pad(instant.getDate(), 2),
  ].join("-");
}

function subscribe(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const waitForMidnight = () => {
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    clearTimeout(timer);
    timer = setTimeout(follow, midnight.getTime() - now.getTime() + 50);
  };
  // Timers sleep with the device: the day is read again when it wakes up.
  const follow = () => {
    onChange();
    waitForMidnight();
  };
  waitForMidnight();
  document.addEventListener("visibilitychange", follow);
  window.addEventListener("focus", follow);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", follow);
    window.removeEventListener("focus", follow);
  };
}

/**
 * The current day, followed past midnight and when the application comes back
 * to the foreground. `undefined` in the prerender, which has no day.
 */
export function useToday(): CivilDate | undefined {
  return useSyncExternalStore(
    subscribe,
    () => localDay(new Date()),
    () => undefined,
  );
}
