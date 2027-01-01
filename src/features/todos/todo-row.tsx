"use client";

import {
  CalendarArrowDown,
  Check,
  Flag,
  Folder,
  Hourglass,
  StickyNote,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useRef, type KeyboardEventHandler, type ReactNode } from "react";

import { formatDay } from "@/lib/dates/format";
import type { PlacedTodo } from "@/lib/local-db/reads";
import { ownSpaceFirst } from "@/lib/local-db/use-projects";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Project, Space } from "@/lib/model/schema";
import { shortcutKey } from "@/lib/shortcuts";
import type { TextRange } from "@/lib/text-search";
import { cn } from "@/lib/utils";

import { openTodo, useOpenTodoId } from "./open-todo";
import { nextWeekOf, tomorrowOf } from "./postpone";
import { PostponeMenu } from "./postpone-menu";
import { PriorityMark } from "./priority-mark";
import { INERT, useRowClick } from "./use-row-click";
import { useSwipeLeft } from "./use-swipe-left";
import type { TodoActions } from "./use-todo-actions";

/**
 * The columns on desktop, shared with their headings. Past 1280 px, they grow
 * with the title, to leave no single gap to cross up to the due date.
 */
export const COLUMNS =
  "lg:grid lg:grid-cols-[1.75rem_minmax(0,1fr)_max(10rem,40%-15rem)_max(6rem,16%-4rem)_max(6.5rem,16%-3.5rem)_7rem] lg:items-center lg:max-huge:group-has-data-detail/shell:grid-cols-[1.75rem_minmax(0,1fr)_0_0_6rem_0]";
/**
 * Next to the detail, the list keeps the title and the due date only, up to
 * the screens that have room for both.
 */
export const WITHOUT_DETAIL = "lg:max-huge:group-has-data-detail/shell:hidden";

const SPACE_NAMES: Record<Space, string> = { pro: "Pro", perso: "Perso" };

/** The shape says the space: a square for Pro, a disc for Perso. */
function DoneCheckbox({
  title,
  space,
  isDone,
  isWaiting,
  onChange,
}: {
  title: string;
  /** Null while its project has not reached this device. */
  space: Space | null;
  isDone: boolean;
  isWaiting: boolean;
  onChange: (isDone: boolean) => void;
}) {
  const details = [
    ...(space === null ? [] : [SPACE_NAMES[space]]),
    ...(isWaiting ? ["en attente"] : []),
  ];
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isDone}
      aria-label={
        details.length === 0 ? title : `${title} (${details.join(", ")})`
      }
      onClick={() => onChange(!isDone)}
      className={cn(
        "group/check relative grid size-11 flex-none place-items-center lg:h-9 lg:w-7 lg:justify-items-start",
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
        {isWaiting ? (
          <Hourglass
            aria-hidden="true"
            className="size-3.5 stroke-[2.5] lg:size-3"
          />
        ) : (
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
        )}
      </span>
    </button>
  );
}

/** A longer word, like an address, may break: the mark follows it as it can. */
const LONGEST_KEPT_WORD = 24;

/** A part of a text, where what the search found is marked. */
function MarkedText({
  text,
  ranges = [],
  from = 0,
  to = text.length,
}: {
  text: string;
  ranges?: readonly TextRange[];
  from?: number;
  to?: number;
}) {
  const parts: ReactNode[] = [];
  let position = from;
  for (const range of ranges) {
    const start = Math.max(range.start, position);
    const end = Math.min(range.end, to);
    if (start >= end) continue;
    parts.push(
      text.slice(position, start),
      <mark
        key={start}
        className="rounded-[2px] bg-secondary font-semibold text-foreground shadow-[inset_0_-2px_0_var(--foreground)]"
      >
        {text.slice(start, end)}
      </mark>,
    );
    position = end;
  }
  return (
    <>
      {parts}
      {text.slice(position, to)}
    </>
  );
}

/** The mark of a note stays with the last word: never alone on its line. */
function TitleWithNote({
  title,
  ranges,
}: {
  title: string;
  ranges?: readonly TextRange[];
}) {
  const start = title.lastIndexOf(" ") + 1;
  const last = title.slice(start);
  return (
    <>
      <MarkedText text={title} ranges={ranges} to={start} />
      <span
        className={
          last.length <= LONGEST_KEPT_WORD ? "whitespace-nowrap" : undefined
        }
      >
        <MarkedText text={title} ranges={ranges} from={start} />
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

/** What a screen says of a todo, in the column of « prévu le ». */
export interface Mark {
  icon: LucideIcon;
  /** Read out before the text. */
  label: string;
  text: string;
  isLate?: boolean;
}

/** What the search found in a todo. */
export interface FoundText {
  title: readonly TextRange[];
  /** The part of the note that holds what the title does not. */
  excerpt: { text: string; ranges: readonly TextRange[] } | null;
}

/** A gesture in one click. */
export interface QuickAction {
  label: string;
  /** Its name, before the title of the todo. The label when left out. */
  name?: string;
  /** On mobile too, where the swipe does not do the same. */
  isAlways?: boolean;
  onSelect: (item: PlacedTodo) => void;
}

/** The menu of the row: « Reporter » unless the todo has no date yet. */
export interface RowMenu {
  title: string;
  /** Those a todo can be put in, by name. */
  projects?: readonly Project[];
}

const REPORT: RowMenu = { title: "Reporter" };

interface RowProps {
  item: PlacedTodo;
  today: CivilDate;
  /** The day that goes without saying where the row is: not repeated. */
  impliedDay?: CivilDate;
  /** The day of the group: a todo is recalled there when it is due. */
  reminderDay?: CivilDate;
  /** The month of the group, `AAAA-MM`: its dates do not repeat it. */
  month?: string;
  mark?: (item: PlacedTodo) => Mark | undefined;
  found?: (item: PlacedTodo) => FoundText | undefined;
  /**
   * Among done todos only: nothing is struck, the dates it had no longer
   * count, and unticking says where the todo goes back.
   */
  isHistory?: boolean;
  quick?: QuickAction;
  /** Null for a screen where the day of a todo does not count. */
  menu?: RowMenu | null;
  /** False where every todo is in the same project. */
  hasProject?: boolean;
  actions: TodoActions;
}

/** The dates and the project: under the title, or in columns on desktop. */
function Details({
  item: { todo, project: ownProject },
  today,
  impliedDay,
  reminderDay,
  month,
  isHistory,
  hasProject,
  mark,
}: Pick<
  RowProps,
  | "item"
  | "today"
  | "impliedDay"
  | "reminderDay"
  | "month"
  | "isHistory"
  | "hasProject"
> & {
  mark: Mark | undefined;
}) {
  const project = hasProject ? ownProject : null;
  const write = (date: CivilDate) =>
    formatDay(date, month && date.startsWith(month) ? date : today, "compact");
  const isInDatedGroup = reminderDay !== undefined || month !== undefined;
  const isDone = todo.status === "done";
  const dueOn = isHistory ? null : todo.dueOn;
  const plannedOn =
    mark !== undefined || isHistory || todo.plannedOn === impliedDay
      ? null
      : todo.plannedOn;
  if (!mark && plannedOn === null && dueOn === null && project === null) {
    return null;
  }
  return (
    <div className="mt-0.5 flex flex-wrap gap-x-3 text-[0.8125rem]/4.5 text-muted-foreground lg:contents">
      {mark === undefined ? null : (
        <span
          className={cn(
            META,
            "lg:col-start-4",
            WITHOUT_DETAIL,
            mark.isLate && IS_LATE,
          )}
        >
          <mark.icon
            aria-hidden="true"
            className={cn(META_ICON, "lg:hidden")}
          />
          <span className="sr-only">{mark.label}</span> {mark.text}
        </span>
      )}
      {plannedOn === null ? null : (
        <span
          className={cn(
            META,
            "lg:col-start-4",
            WITHOUT_DETAIL,
            !isDone && plannedOn < today && IS_LATE,
          )}
        >
          <Sun aria-hidden="true" className={cn(META_ICON, "lg:hidden")} />
          <span className="sr-only">Prévu</span>{" "}
          {plannedOn === today && !isInDatedGroup
            ? "aujourd’hui"
            : write(plannedOn)}
        </span>
      )}
      {dueOn === null ? null : dueOn === reminderDay ? (
        <span
          className={cn(
            META,
            "font-semibold text-foreground max-lg:order-first lg:col-start-5",
          )}
        >
          <Flag aria-hidden="true" className={META_ICON} />
          <span className="lg:sr-only">Échéance</span>{" "}
          <span className="max-lg:hidden">ce jour</span>
        </span>
      ) : (
        <span
          className={cn(
            META,
            "lg:col-start-5",
            !isDone && dueOn <= today && IS_LATE,
          )}
        >
          <Flag aria-hidden="true" className={META_ICON} />
          <span className="sr-only">Échéance</span>{" "}
          {dueOn === today ? "aujourd’hui" : write(dueOn)}
        </span>
      )}
      {project === null ? null : (
        <span
          className={cn(META, "min-w-0 lg:col-start-3 lg:pr-3", WITHOUT_DETAIL)}
        >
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
  todoId,
  isEnabled,
  className,
  onSwipe,
  onKeyDown,
  children,
}: {
  /** Opened by a click on the row. */
  todoId: string;
  isEnabled: boolean;
  className: string;
  onSwipe: () => void;
  onKeyDown: KeyboardEventHandler;
  children: ReactNode;
}) {
  const { offset, handlers } = useSwipeLeft(onSwipe);
  const click = useRowClick(todoId);
  return (
    // Only while it slides: at rest, it would cut the outline of the focus.
    <div
      onKeyDown={onKeyDown}
      className={offset === 0 ? undefined : "relative overflow-hidden"}
    >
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
        {...click}
        {...(isEnabled ? handlers : undefined)}
        style={
          offset === 0 ? undefined : { transform: `translateX(${offset}px)` }
        }
        className={cn("relative cursor-pointer touch-pan-y", className)}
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
  reminderDay,
  month,
  mark,
  found,
  isHistory = false,
  quick,
  menu = REPORT,
  hasProject = true,
  actions,
}: RowProps) {
  const { todo, space } = item;
  const isDone = todo.status === "done";
  const isOpened = useOpenTodoId() === todo.id;
  const text = found?.(item);
  const postpone = (date: CivilDate | null) => actions.postpone([todo], date);
  const toTomorrow = () => postpone(tomorrowOf(today));
  const setDone = (next: boolean) =>
    isHistory && !next ? actions.resume(item) : actions.setDone(todo, next);
  const menuButton = useRef<HTMLButtonElement>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const canPostpone = !isDone && menu !== null;
  /** Next to the detail, a row may have no button to hang the menu to. */
  const isMenuShown = () =>
    buttons.current !== null &&
    getComputedStyle(buttons.current).display !== "none";
  const onShortcut = (key: string | null): boolean => {
    if (key === "c") setDone(!isDone);
    else if (key === "d" && canPostpone) toTomorrow();
    else if (key === "s" && canPostpone) postpone(nextWeekOf(today));
    else if (key === "r" && canPostpone && isMenuShown())
      menuButton.current?.click();
    else if (key === "w" && !isDone)
      if (todo.status === "waiting") actions.resume(item);
      else actions.setStatus(todo, "waiting");
    else return false;
    return true;
  };
  return (
    <SwipeToTomorrow
      todoId={todo.id}
      isEnabled={canPostpone}
      onSwipe={toTomorrow}
      onKeyDown={(event) => {
        if (onShortcut(shortcutKey(event.nativeEvent))) event.preventDefault();
      }}
      className={cn(
        COLUMNS,
        "flex items-start border-b border-border bg-background pl-1 transition-colors duration-(--motion-fast) has-[[data-popup-open]]:bg-muted motion-reduce:transition-none lg:min-h-9 lg:pl-0 hover:lg:bg-muted",
        isOpened && "bg-muted",
      )}
    >
      {/* Around the checkbox: missing it must not open the detail. */}
      <span
        {...INERT}
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-12 cursor-default lg:w-7"
      />
      <DoneCheckbox
        title={todo.title}
        space={space}
        isDone={isDone}
        isWaiting={todo.status === "waiting"}
        onChange={setDone}
      />
      <div className="min-h-11 min-w-0 flex-1 py-2.75 lg:contents">
        <button
          type="button"
          data-todo-title={todo.id}
          aria-current={isOpened || undefined}
          onClick={() => openTodo(todo.id)}
          className={cn(
            // The whole width opens, down to the details under the title.
            "-my-2.75 block w-full cursor-pointer py-2.75 text-left wrap-anywhere lg:col-start-2 lg:row-start-1 lg:my-0 lg:py-2 lg:pr-4 wide:pr-[max(1rem,100%-48rem)]",
            isDone && !isHistory && "text-muted-foreground line-through",
          )}
        >
          {todo.priority === null ? null : (
            <>
              <span className="sr-only">Priorité {todo.priority},</span>{" "}
              <PriorityMark
                isHidden
                priority={todo.priority}
                isDone={isDone}
                className="mr-1.5 align-[0.0625rem] lg:text-[0.6875rem]/3.75"
              />
            </>
          )}
          {todo.note === null || text?.excerpt ? (
            <MarkedText text={todo.title} ranges={text?.title} />
          ) : (
            <TitleWithNote title={todo.title} ranges={text?.title} />
          )}
        </button>
        <Details
          item={item}
          today={today}
          impliedDay={impliedDay}
          hasProject={hasProject}
          reminderDay={reminderDay}
          month={month}
          isHistory={isHistory}
          mark={mark?.(item)}
        />
        {text?.excerpt ? (
          <p className="mt-0.5 text-sm/5 wrap-anywhere text-muted-foreground lg:col-[2/-1] lg:-mt-1.5 lg:mb-2 lg:text-[0.8125rem]/4.5 wide:max-w-3xl">
            <MarkedText {...text.excerpt} />
          </p>
        ) : null}
      </div>
      {isDone ? null : (
        <div
          ref={buttons}
          className={cn(
            "flex justify-end lg:col-start-6 lg:row-start-1",
            WITHOUT_DETAIL,
          )}
        >
          {quick === undefined ? null : (
            <button
              type="button"
              aria-label={`${quick.name ?? quick.label} : ${todo.title}`}
              onClick={() => quick.onSelect(item)}
              className={cn(
                "rounded-md font-medium text-muted-foreground hover:bg-accent hover:text-foreground lg:min-h-7 lg:px-2 lg:text-[0.8125rem]",
                quick.isAlways
                  ? "max-lg:min-h-11 max-lg:px-3 max-lg:text-sm max-lg:font-semibold max-lg:text-foreground"
                  : "max-lg:hidden",
              )}
            >
              {quick.label}
            </button>
          )}
          {menu === null ? null : (
            <PostponeMenu
              triggerRef={menuButton}
              label={`${menu.title} : ${todo.title}`}
              title={menu.title}
              detail={todo.title}
              today={today}
              plannedOn={todo.plannedOn}
              projectChoice={
                menu.projects && {
                  projects: ownSpaceFirst(menu.projects, space),
                  onSelect: (project) => actions.moveToProject(item, project),
                }
              }
              onPostpone={postpone}
              triggerClassName="grid size-11 flex-none place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground data-popup-open:bg-accent data-popup-open:text-foreground lg:h-7 lg:w-8"
            >
              <CalendarArrowDown
                aria-hidden="true"
                className="size-5 stroke-[1.75] lg:size-4.25"
              />
            </PostponeMenu>
          )}
        </div>
      )}
    </SwipeToTomorrow>
  );
}
