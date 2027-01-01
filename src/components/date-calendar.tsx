"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { addDays, addMonths, weekdayOf } from "@/lib/dates/civil-date";
import { formatDay, formatMonth } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const MONTH_BUTTON =
  "flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:invisible lg:size-8";

const firstOf = (date: CivilDate): CivilDate => `${date.slice(0, 7)}-01`;

/**
 * One month to choose a day in, today or later. The arrows move from day to
 * day and « Page » from month to month; only one day is in the tab order.
 */
export function DateCalendar({
  value,
  today,
  onSelect,
  autoFocus = false,
  className,
}: {
  value: CivilDate | null;
  today: CivilDate;
  /** The day pressed, which may be `value`. */
  onSelect: (date: CivilDate) => void;
  /** Puts the focus on the chosen day, or on today. */
  autoFocus?: boolean;
  className?: string;
}) {
  const [active, setActive] = useState(
    value !== null && value > today ? value : today,
  );
  const grid = useRef<HTMLDivElement>(null);
  // Set by a key: the day it leads to may be drawn by the next render only.
  const mustFocus = useRef(autoFocus);
  // A layout effect: the next key goes to the new day, not to the one before.
  useLayoutEffect(() => {
    if (!mustFocus.current) return;
    mustFocus.current = false;
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [active]);

  const first = firstOf(active);
  const month = active.slice(0, 7);
  const lastDay = Number(addDays(addMonths(first, 1), -1).slice(8));
  const goTo = (date: CivilDate) => setActive(date < today ? today : date);

  const onKeyDown = (event: KeyboardEvent) => {
    const moves: Record<string, () => CivilDate> = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      PageUp: () => addMonths(active, -1),
      PageDown: () => addMonths(active, 1),
    };
    const move = moves[event.key];
    if (move === undefined || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    event.preventDefault();
    mustFocus.current = true;
    goTo(move());
  };

  return (
    <div className={className}>
      <div className="flex items-center justify-between font-semibold">
        <button
          type="button"
          aria-label="Mois précédent"
          disabled={first <= today}
          onClick={() => goTo(addMonths(first, -1))}
          className={MONTH_BUTTON}
        >
          <ChevronLeft aria-hidden="true" className="size-5 stroke-[1.75]" />
        </button>
        <span aria-live="polite" className="first-letter:uppercase">
          {formatMonth(month)}
        </span>
        <button
          type="button"
          aria-label="Mois suivant"
          onClick={() => goTo(addMonths(first, 1))}
          className={MONTH_BUTTON}
        >
          <ChevronRight aria-hidden="true" className="size-5 stroke-[1.75]" />
        </button>
      </div>
      <div
        ref={grid}
        role="group"
        aria-label={formatMonth(month)}
        onKeyDown={onKeyDown}
        className="grid grid-cols-7 text-center"
      >
        {WEEKDAYS.map((weekday) => (
          <span
            key={weekday}
            aria-hidden="true"
            className="text-xs/5 text-muted-foreground"
          >
            {weekday}
          </span>
        ))}
        {Array.from({ length: lastDay }, (_, index) => {
          const date = addDays(first, index);
          return (
            <button
              key={date}
              type="button"
              tabIndex={date === active ? 0 : -1}
              aria-label={formatDay(date, today)}
              aria-pressed={date === value}
              aria-current={date === today ? "date" : undefined}
              disabled={date < today}
              onClick={() => onSelect(date)}
              style={
                index === 0 ? { gridColumnStart: weekdayOf(date) } : undefined
              }
              className={cn(
                "h-11 rounded-md tabular-nums hover:bg-accent disabled:bg-transparent disabled:text-muted-foreground lg:h-8",
                "aria-pressed:bg-primary aria-pressed:font-bold aria-pressed:text-primary-foreground",
                date === today &&
                  "font-bold underline decoration-2 underline-offset-4",
              )}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
