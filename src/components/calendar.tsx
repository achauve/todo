"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { addDays, addMonths, weekdayOf } from "@/lib/dates/civil-date";
import { formatLongDay, formatMonth } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";

const WEEKDAYS = [
  ["lun.", "lundi"],
  ["mar.", "mardi"],
  ["mer.", "mercredi"],
  ["jeu.", "jeudi"],
  ["ven.", "vendredi"],
  ["sam.", "samedi"],
  ["dim.", "dimanche"],
] as const;

const firstOfMonth = (date: CivilDate) => `${date.slice(0, 7)}-01`;

/** Where a key moves from a day. */
const MOVES: Record<string, (date: CivilDate) => CivilDate> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  Home: (date) => addDays(date, 1 - weekdayOf(date)),
  End: (date) => addDays(date, 7 - weekdayOf(date)),
  PageUp: (date) => addMonths(date, -1),
  PageDown: (date) => addMonths(date, 1),
};

const ARROW =
  "grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40 lg:h-7 lg:w-8";

/**
 * One month, to choose a day. Tab reaches one day, the arrows go to the
 * others, Page up and Page down to the other months.
 */
export function Calendar({
  today,
  value,
  min,
  autoFocus = false,
  onSelect,
}: {
  today: CivilDate;
  value: CivilDate | null;
  /** The first day that can be chosen. */
  min?: CivilDate;
  /** Takes the focus as it opens. */
  autoFocus?: boolean;
  onSelect: (date: CivilDate) => void;
}) {
  const notBefore = (date: CivilDate) =>
    min !== undefined && date < min ? min : date;
  /** The day that Tab reaches; its month is the one shown. */
  const [current, setCurrent] = useState(() => notBefore(value ?? today));
  const button = useRef<HTMLButtonElement>(null);
  const takesFocus = useRef(autoFocus);
  useEffect(() => {
    if (takesFocus.current) button.current?.focus();
    takesFocus.current = false;
  }, [current]);

  const first = firstOfMonth(current);
  const count = Number(addDays(addMonths(first, 1), -1).slice(8));
  const days = Array.from({ length: count }, (_, index) =>
    addDays(first, index),
  );

  function onKeyDown(event: KeyboardEvent) {
    const move = MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const next = notBefore(move(current));
    if (next === current) return;
    takesFocus.current = true;
    setCurrent(next);
  }

  return (
    <div className="px-3 py-1">
      <div className="flex items-center justify-between font-semibold">
        <button
          type="button"
          aria-label="Mois précédent"
          disabled={min !== undefined && first <= min}
          onClick={() => setCurrent(notBefore(addMonths(first, -1)))}
          className={ARROW}
        >
          <ChevronLeft aria-hidden="true" className="size-5 lg:size-4.25" />
        </button>
        <p aria-live="polite" className="first-letter:uppercase">
          {formatMonth(current)}
        </p>
        <button
          type="button"
          aria-label="Mois suivant"
          onClick={() => setCurrent(addMonths(first, 1))}
          className={ARROW}
        >
          <ChevronRight aria-hidden="true" className="size-5 lg:size-4.25" />
        </button>
      </div>
      <div
        role="group"
        aria-label={formatMonth(current)}
        onKeyDown={onKeyDown}
        className="grid grid-cols-7 text-center"
      >
        {WEEKDAYS.map(([short, long]) => (
          <abbr
            key={long}
            title={long}
            aria-hidden="true"
            className="text-xs/5 text-muted-foreground no-underline"
          >
            {short}
          </abbr>
        ))}
        {days.map((day, index) => (
          <button
            key={day}
            ref={day === current ? button : undefined}
            type="button"
            tabIndex={day === current ? 0 : -1}
            aria-label={formatLongDay(day, today)}
            aria-pressed={day === value}
            aria-current={day === today ? "date" : undefined}
            disabled={min !== undefined && day < min}
            onClick={() => onSelect(day)}
            style={
              index === 0 ? { gridColumnStart: weekdayOf(day) } : undefined
            }
            className="h-11 rounded-md tabular-nums hover:bg-accent disabled:bg-transparent disabled:text-muted-foreground aria-pressed:bg-primary aria-pressed:font-bold aria-pressed:text-primary-foreground aria-[current=date]:font-bold aria-[current=date]:underline aria-[current=date]:decoration-2 aria-[current=date]:underline-offset-4 lg:h-8"
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
}
