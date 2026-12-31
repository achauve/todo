"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import {
  CalendarArrowDown,
  CalendarDays,
  CalendarPlus,
  CalendarX2,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { DateCalendar } from "@/components/date-calendar";
import { formatDay } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";
import { cn } from "@/lib/utils";

import { nextWeekOf, tomorrowOf } from "./postpone";

const SHEET =
  "bg-popover text-popover-foreground shadow-(--elevation) outline-none max-lg:rounded-t-xl max-lg:pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:rounded-lg";

function Heading({ title, detail }: { title: string; detail: string }) {
  return (
    <>
      <span className="block text-[0.9375rem]/5 font-semibold">{title}</span>
      <span className="block truncate text-sm/5 text-muted-foreground">
        {detail}
      </span>
    </>
  );
}

function Option({
  icon: Icon,
  label,
  detail,
  className,
  onSelect,
}: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  className?: string;
  onSelect: () => void;
}) {
  return (
    <Menu.Item
      onClick={onSelect}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 px-4 outline-none data-highlighted:bg-accent lg:min-h-8 lg:rounded-md lg:px-2.5",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className="size-5 flex-none stroke-[1.75] text-muted-foreground lg:size-4.25"
      />
      <span className="flex-1">{label}</span>
      {detail === undefined ? null : (
        <span className="text-sm text-muted-foreground tabular-nums lg:text-[0.8125rem]">
          {detail}
        </span>
      )}
    </Menu.Item>
  );
}

/**
 * « Reporter »: the other dates of one or several todos. A sheet from the
 * bottom of the screen on mobile, a menu hung to its button on desktop.
 */
export function PostponeMenu({
  label,
  title,
  detail,
  today,
  plannedOn,
  triggerClassName,
  children,
  onPostpone,
}: {
  /** Name of the button. Its content when left out. */
  label?: string;
  title: string;
  detail: string;
  today: CivilDate;
  /** The day it has, for one todo; null when there is none to remove. */
  plannedOn: CivilDate | null;
  triggerClassName?: string;
  /** What the button shows. */
  children: ReactNode;
  onPostpone: (date: CivilDate | null) => void;
}) {
  const [isPicking, setIsPicking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tomorrow = tomorrowOf(today);
  const nextWeek = nextWeekOf(today);
  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          ref={trigger}
          aria-label={label}
          className={triggerClassName}
        >
          {children}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Backdrop className="fixed inset-0 z-20 max-lg:bg-overlay" />
          <Menu.Positioner
            side="bottom"
            align="end"
            sideOffset={4}
            className="z-21 max-lg:fixed! max-lg:inset-x-0! max-lg:top-auto! max-lg:bottom-0! max-lg:transform-none!"
          >
            {/* Closed for the calendar, which takes the focus itself. */}
            <Menu.Popup
              finalFocus={() => (isPicking ? false : trigger.current)}
              className={cn(SHEET, "lg:w-72 lg:p-1")}
            >
              <Menu.Group>
                <Menu.GroupLabel className="border-b border-border px-4 pt-3 pb-2.5 lg:px-2.5 lg:pt-1.5 lg:pb-2">
                  <Heading title={title} detail={detail} />
                </Menu.GroupLabel>
                <Option
                  icon={Sun}
                  label="Aujourd’hui"
                  detail={formatDay(today, today, "compact")}
                  onSelect={() => onPostpone(today)}
                />
                <Option
                  icon={CalendarArrowDown}
                  label="Demain"
                  detail={formatDay(tomorrow, today, "compact")}
                  onSelect={() => onPostpone(tomorrow)}
                />
                <Option
                  icon={CalendarDays}
                  label="Semaine prochaine"
                  detail={formatDay(nextWeek, today, "compact")}
                  onSelect={() => onPostpone(nextWeek)}
                />
                <Option
                  icon={CalendarPlus}
                  label="Choisir une date"
                  onSelect={() => setIsPicking(true)}
                />
                {plannedOn === null ? null : (
                  <Option
                    icon={CalendarX2}
                    label="Retirer la date"
                    className="border-t border-border lg:rounded-t-none"
                    onSelect={() => onPostpone(null)}
                  />
                )}
              </Menu.Group>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Dialog.Root open={isPicking} onOpenChange={setIsPicking}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-20 bg-overlay" />
          <Dialog.Popup
            finalFocus={trigger}
            className={cn(
              SHEET,
              "fixed inset-x-0 bottom-0 z-21 lg:inset-x-auto lg:top-28 lg:bottom-auto lg:left-1/2 lg:w-76 lg:-translate-x-1/2 lg:pb-2",
            )}
          >
            <Dialog.Title className="border-b border-border px-4 pt-3 pb-2.5">
              <Heading title={title} detail={detail} />
            </Dialog.Title>
            <DateCalendar
              today={today}
              value={plannedOn}
              autoFocus
              className="px-3 py-1 lg:px-4 lg:py-1.5"
              onSelect={(date) => {
                setIsPicking(false);
                onPostpone(date);
              }}
            />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
