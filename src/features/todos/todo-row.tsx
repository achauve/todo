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
import type { ReactNode } from "react";

import { formatDay } from "@/lib/dates/format";
import type { PlacedTodo } from "@/lib/local-db/reads";
import { ownSpaceFirst } from "@/lib/local-db/use-projects";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Project, Space, TodoStatus } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import { openTodo, useOpenTodoId } from "./open-todo";
import { tomorrowOf } from "./postpone";
import { PostponeMenu } from "./postpone-menu";
import { useSwipeLeft } from "./use-swipe-left";
import type { TodoActions } from "./use-todo-actions";

/** The columns on desktop, shared with their headings. */
export const COLUMNS =
  "lg:grid lg:grid-cols-[1.75rem_minmax(0,1fr)_10rem_6rem_6.5rem_7rem] lg:items-center lg:group-has-data-detail/shell:grid-cols-[1.75rem_minmax(0,1fr)_0_0_6rem_0]";
/** Next to the detail, the list keeps the title and the due date only. */
export const WITHOUT_DETAIL = "lg:group-has-data-detail/shell:hidden";

const SPACE_NAMES: Record<Space, string> = { pro: "Pro", perso: "Perso" };

/** The shape says the space: a square for Pro, a disc for Perso. */
function DoneCheckbox({
  title,
  space,
  status,
  onChange,
}: {
  title: string;
  /** Null while its project has not reached this device. */
  space: Space | null;
  status: TodoStatus;
  onChange: (isDone: boolean) => void;
}) {
  const isDone = status === "done";
  const Icon = status === "waiting" ? Hourglass : Check;
  const said = [
    space === null ? null : SPACE_NAMES[space],
    status === "waiting" ? "en attente" : null,
  ].filter((part) => part !== null);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isDone}
      aria-label={said.length === 0 ? title : `${title} (${said.join(", ")})`}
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
        <Icon
          aria-hidden="true"
          className={cn(
            "size-3.5 lg:size-3",
            status === "waiting" ? "stroke-[2.5]" : "stroke-3",
            status === "open" && "invisible",
            status === "waiting"
              ? "text-current"
              : space === null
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

/** What a screen says of a todo, in the column of « prévu le ». */
export interface Mark {
  icon: LucideIcon;
  /** Read out before the text. */
  label: string;
  text: string;
  isLate?: boolean;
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

/** The dates and the project: under the title, or in columns on desktop. */
function Details({
  item: { todo, project: ownProject },
  today,
  impliedDay,
  hasProject,
  mark,
}: {
  item: PlacedTodo;
  today: CivilDate;
  impliedDay: CivilDate | undefined;
  hasProject: boolean;
  mark: Mark | undefined;
}) {
  const project = hasProject ? ownProject : null;
  const isDone = todo.status === "done";
  const { dueOn } = todo;
  const plannedOn =
    mark !== undefined || todo.plannedOn === impliedDay ? null : todo.plannedOn;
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
  mark,
  quick,
  menu = REPORT,
  hasProject = true,
  isHistory = false,
  actions,
}: {
  item: PlacedTodo;
  today: CivilDate;
  /** The day that goes without saying where the row is: not repeated. */
  impliedDay?: CivilDate;
  mark?: (item: PlacedTodo) => Mark | undefined;
  quick?: QuickAction;
  /** Null when the screen has none. */
  menu?: RowMenu | null;
  /** False where every todo is in the same project. */
  hasProject?: boolean;
  /** Among done todos only, the titles are not crossed out. */
  isHistory?: boolean;
  actions: TodoActions;
}) {
  const { todo, space } = item;
  const isDone = todo.status === "done";
  const isOpened = useOpenTodoId() === todo.id;
  const postpone = (date: CivilDate | null) => actions.postpone([todo], date);
  const toTomorrow = () => postpone(tomorrowOf(today));
  return (
    <SwipeToTomorrow
      isEnabled={!isDone}
      onSwipe={toTomorrow}
      className={cn(
        COLUMNS,
        "flex items-start border-b border-border bg-background pl-1 transition-colors duration-(--motion-fast) has-[[data-popup-open]]:bg-muted motion-reduce:transition-none lg:min-h-9 lg:pl-0 hover:lg:bg-muted",
        isOpened && "bg-muted",
      )}
    >
      <DoneCheckbox
        title={todo.title}
        space={space}
        status={todo.status}
        onChange={(next) => actions.setDone(todo, next)}
      />
      <div className="min-h-11 min-w-0 flex-1 py-2.75 lg:contents">
        <button
          type="button"
          data-todo-title={todo.id}
          aria-current={isOpened || undefined}
          onClick={() => openTodo(todo.id)}
          className={cn(
            // The whole width opens, down to the details under the title.
            "-my-2.75 block w-full py-2.75 text-left wrap-anywhere lg:col-start-2 lg:row-start-1 lg:my-0 lg:py-2 lg:pr-4",
            isDone && !isHistory && "text-muted-foreground line-through",
          )}
        >
          {todo.note === null ? (
            todo.title
          ) : (
            <TitleWithNote title={todo.title} />
          )}
        </button>
        <Details
          item={item}
          today={today}
          impliedDay={impliedDay}
          hasProject={hasProject}
          mark={mark?.(item)}
        />
      </div>
      {isDone ? null : (
        <div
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
