"use client";

import {
  CalendarArrowDown,
  Check,
  Flag,
  Folder,
  StickyNote,
  Sun,
} from "lucide-react";
import type { ReactNode } from "react";

import { formatDay } from "@/lib/dates/format";
import type { PlacedTodo } from "@/lib/local-db/reads";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Space } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import { tomorrowOf } from "./postpone";
import { PostponeMenu } from "./postpone-menu";
import { useSwipeLeft } from "./use-swipe-left";
import type { TodoActions } from "./use-todo-actions";

/** The columns on desktop, shared with their headings. */
export const COLUMNS =
  "lg:grid lg:grid-cols-[1.75rem_minmax(0,1fr)_10rem_6rem_6.5rem_7rem] lg:items-center";

const SPACE_NAMES: Record<Space, string> = { pro: "Pro", perso: "Perso" };

/** The shape says the space: a square for Pro, a disc for Perso. */
function DoneCheckbox({
  title,
  space,
  isDone,
  onChange,
}: {
  title: string;
  /** Null while its project has not reached this device. */
  space: Space | null;
  isDone: boolean;
  onChange: (isDone: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isDone}
      aria-label={space === null ? title : `${title} (${SPACE_NAMES[space]})`}
      onClick={() => onChange(!isDone)}
      className={cn(
        "group/check grid size-11 flex-none place-items-center lg:h-9 lg:w-7 lg:justify-items-start",
        space === null
          ? "text-input"
          : space === "pro"
            ? "text-pro"
            : "text-perso",
      )}
    >
      <span
        className={cn(
          "grid size-5 place-items-center border-2 border-current transition-colors duration-(--motion-fast) group-aria-checked/check:bg-current motion-reduce:transition-none lg:size-4.25",
          space === "perso" ? "rounded-full" : "rounded-[4px]",
          space === "pro" && "group-hover/check:bg-pro-soft",
          space === "perso" && "group-hover/check:bg-perso-soft",
        )}
      >
        <Check
          aria-hidden="true"
          className={cn(
            "invisible size-3.5 stroke-3 group-aria-checked/check:visible lg:size-3",
            space === null
              ? "text-background"
              : space === "pro"
                ? "text-pro-foreground"
                : "text-perso-foreground",
          )}
        />
      </span>
    </button>
  );
}

/** A longer word, like an address, may break: the mark follows it as it can. */
const LONGEST_KEPT_WORD = 24;

/** The mark of a note stays with the last word: never alone on its line. */
function TitleWithNote({ title }: { title: string }) {
  const start = title.lastIndexOf(" ") + 1;
  const last = title.slice(start);
  return (
    <>
      {title.slice(0, start)}
      <span
        className={
          last.length <= LONGEST_KEPT_WORD ? "whitespace-nowrap" : undefined
        }
      >
        {last}
        <StickyNote
          aria-hidden="true"
          className="ml-1 inline size-4 stroke-[1.75] align-[-0.125rem] text-muted-foreground"
        />
      </span>
      <span className="sr-only">, avec une note</span>
    </>
  );
}

const META = "inline-flex items-center gap-1 lg:row-start-1";
const META_ICON = "size-3.25 flex-none stroke-[1.75]";
const IS_LATE = "font-semibold text-late";

/** The dates and the project: under the title, or in columns on desktop. */
function Details({
  item: { todo, project },
  today,
  impliedDay,
}: {
  item: PlacedTodo;
  today: CivilDate;
  impliedDay: CivilDate | undefined;
}) {
  const isDone = todo.status === "done";
  const { dueOn } = todo;
  const plannedOn = todo.plannedOn === impliedDay ? null : todo.plannedOn;
  if (plannedOn === null && dueOn === null && project === null) return null;
  return (
    <div className="mt-0.5 flex flex-wrap gap-x-3 text-[0.8125rem]/4.5 text-muted-foreground lg:contents">
      {plannedOn === null ? null : (
        <span
          className={cn(
            META,
            "lg:col-start-4",
            !isDone && plannedOn < today && IS_LATE,
          )}
        >
          <Sun aria-hidden="true" className={cn(META_ICON, "lg:hidden")} />
          <span className="sr-only">Prévu</span>{" "}
          {formatDay(plannedOn, today, "compact")}
        </span>
      )}
      {dueOn === null ? null : (
        <span
          className={cn(
            META,
            "lg:col-start-5",
            !isDone && dueOn <= today && IS_LATE,
          )}
        >
          <Flag aria-hidden="true" className={META_ICON} />
          <span className="sr-only">Échéance</span>{" "}
          {dueOn === today ? "aujourd’hui" : formatDay(dueOn, today, "compact")}
        </span>
      )}
      {project === null ? null : (
        <span className={cn(META, "min-w-0 lg:col-start-3 lg:pr-3")}>
          <Folder aria-hidden="true" className={cn(META_ICON, "lg:hidden")} />
          <span className="sr-only">Projet</span>{" "}
          <span className="truncate">{project.name}</span>
        </span>
      )}
    </div>
  );
}

/** Uncovers « Demain » as the row slides to the left. */
function SwipeToTomorrow({
  isEnabled,
  className,
  onSwipe,
  children,
}: {
  isEnabled: boolean;
  className: string;
  onSwipe: () => void;
  children: ReactNode;
}) {
  const { offset, handlers } = useSwipeLeft(onSwipe);
  return (
    // Only while it slides: at rest, it would cut the outline of the focus.
    <div className={offset === 0 ? undefined : "relative overflow-hidden"}>
      {offset === 0 ? null : (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-end bg-primary text-[0.9375rem] font-semibold text-primary-foreground"
        >
          <span className="flex w-32 items-center gap-1.5 pl-5">
            <CalendarArrowDown className="size-5 stroke-[1.75]" />
            Demain
          </span>
        </div>
      )}
      <div
        {...(isEnabled ? handlers : undefined)}
        style={
          offset === 0 ? undefined : { transform: `translateX(${offset}px)` }
        }
        className={cn("touch-pan-y", className)}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * A todo in a list, the same on every screen. Everything the swipe does, the
 * menu « Reporter » does too.
 */
export function TodoRow({
  item,
  today,
  impliedDay,
  hasQuickPostpone = false,
  actions,
}: {
  item: PlacedTodo;
  today: CivilDate;
  /** The day that goes without saying where the row is: not repeated. */
  impliedDay?: CivilDate;
  /** « Demain » in one click, on desktop: for the late ones. */
  hasQuickPostpone?: boolean;
  actions: TodoActions;
}) {
  const { todo, space } = item;
  const isDone = todo.status === "done";
  const postpone = (date: CivilDate | null) => actions.postpone([todo], date);
  const toTomorrow = () => postpone(tomorrowOf(today));
  return (
    <SwipeToTomorrow
      isEnabled={!isDone}
      onSwipe={toTomorrow}
      className={cn(
        COLUMNS,
        "flex items-start border-b border-border bg-background pl-1 transition-colors duration-(--motion-fast) has-[[data-popup-open]]:bg-muted motion-reduce:transition-none lg:min-h-9 lg:pl-0 hover:lg:bg-muted",
      )}
    >
      <DoneCheckbox
        title={todo.title}
        space={space}
        isDone={isDone}
        onChange={(next) => actions.setDone(todo, next)}
      />
      <div className="min-h-11 min-w-0 flex-1 py-2.75 lg:contents">
        <p
          className={cn(
            "wrap-anywhere lg:col-start-2 lg:row-start-1 lg:py-2 lg:pr-4",
            isDone && "text-muted-foreground line-through",
          )}
        >
          {todo.note === null ? (
            todo.title
          ) : (
            <TitleWithNote title={todo.title} />
          )}
        </p>
        <Details item={item} today={today} impliedDay={impliedDay} />
      </div>
      {isDone ? null : (
        <div className="flex justify-end lg:col-start-6 lg:row-start-1">
          {hasQuickPostpone ? (
            <button
              type="button"
              aria-label={`Reporter à demain : ${todo.title}`}
              onClick={toTomorrow}
              className="min-h-7 rounded-md px-2 text-[0.8125rem] font-medium text-muted-foreground hover:bg-accent hover:text-foreground max-lg:hidden"
            >
              Demain
            </button>
          ) : null}
          <PostponeMenu
            label={`Reporter : ${todo.title}`}
            title="Reporter"
            detail={todo.title}
            today={today}
            plannedOn={todo.plannedOn}
            onPostpone={postpone}
            triggerClassName="grid size-11 flex-none place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground data-popup-open:bg-accent data-popup-open:text-foreground lg:h-7 lg:w-8"
          >
            <CalendarArrowDown
              aria-hidden="true"
              className="size-5 stroke-[1.75] lg:size-4.25"
            />
          </PostponeMenu>
        </div>
      )}
    </SwipeToTomorrow>
  );
}
