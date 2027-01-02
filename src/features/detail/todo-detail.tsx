"use client";

import {
  ArrowLeft,
  Check,
  ChevronsUp,
  Flag,
  Folder,
  Hourglass,
  Inbox,
  Sun,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";

import { isCurrent, SIDEBAR_SCREENS } from "@/components/app-shell/navigation";
import { CHOICE, CHOICES, SpacePicker } from "@/components/space-picker";
import { MENU_INSET } from "@/features/todos/menu-styles";
import {
  closeTodo,
  isTodoOpen,
  titleButtonOf,
  useOpenTodoId,
} from "@/features/todos/open-todo";
import { PostponeMenu } from "@/features/todos/postpone-menu";
import { PriorityMark } from "@/features/todos/priority-mark";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { addDays } from "@/lib/dates/civil-date";
import { formatDay } from "@/lib/dates/format";
import { localToday, useToday } from "@/lib/dates/use-today";
import { getLocalDb, type LocalDb } from "@/lib/local-db/db";
import { readTodo, type PlacedTodo } from "@/lib/local-db/reads";
import { holdTypedTexts, writeTypedTexts } from "@/lib/local-db/typed-texts";
import {
  endTyping,
  keepTypedText,
  typedTextOf,
} from "@/lib/local-db/typed-texts-store";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import {
  listProjects,
  ownSpaceFirst,
  useProjects,
} from "@/lib/local-db/use-projects";
import type { CivilDate } from "@/lib/model/civil-date";
import type { TodoStatus } from "@/lib/model/schema";
import { hasOpenPanel } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

import { NoteField } from "./note-field";
import { PriorityMenu } from "./priority-menu";
import { ProjectMenu } from "./project-menu";
import { TitleField } from "./title-field";

/**
 * The detail of the todo of the address, over the list on mobile and next to
 * it on desktop. Nothing when that todo does not exist any more.
 */
export function TodoDetail() {
  const id = useOpenTodoId();
  // What the last visit had no time to write, or what iOS cut short by
  // suspending the application.
  useEffect(() => {
    holdTypedTexts();
    const writeLeft = () => {
      if (document.visibilityState === "visible") {
        void writeTypedTexts(getLocalDb());
      }
    };
    writeLeft();
    document.addEventListener("visibilitychange", writeLeft);
    return () => document.removeEventListener("visibilitychange", writeLeft);
  }, []);
  // Nothing of a todo stays for the next one: neither draft nor focus.
  return id === null ? null : <OpenTodo key={id} id={id} />;
}

function OpenTodo({ id }: { id: string }) {
  const item = useLiveQuery(
    useCallback((db: LocalDb) => readTodo(db, id), [id]),
  );
  return item ? <Panel item={item} /> : null;
}

const ICON_BUTTON =
  "grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:size-8";
const FIELD =
  "flex min-h-13 w-full items-center gap-3 border-b border-border px-4 text-left lg:min-h-10";
const FIELD_BUTTON = cn(
  FIELD,
  "-outline-offset-2 hover:bg-accent data-popup-open:bg-accent",
);

function FieldLabel({ icon: Icon, name }: { icon: LucideIcon; name: string }) {
  return (
    <>
      <Icon
        aria-hidden="true"
        className="size-5 flex-none stroke-[1.75] text-muted-foreground lg:size-4.25"
      />
      <span className="flex-[0_0_5.5rem] text-[0.9375rem] text-muted-foreground lg:text-sm">
        {name}
      </span>
    </>
  );
}

function FieldValue({
  isLate = false,
  children,
}: {
  isLate?: boolean;
  children: ReactNode;
}) {
  const isEmpty = children === null;
  return (
    <span
      className={cn(
        "min-w-0 flex-1 font-medium wrap-anywhere",
        isEmpty && "font-normal text-muted-foreground",
        isLate && "font-semibold text-late",
      )}
    >
      {isEmpty ? "Ajouter" : children}
    </span>
  );
}

const STATES: { status: TodoStatus; label: string; icon?: LucideIcon }[] = [
  { status: "open", label: "À faire" },
  { status: "waiting", label: "En attente", icon: Hourglass },
  { status: "done", label: "Fait", icon: Check },
];

/** « hier », « lundi 4 janvier ». */
function dayOf(instant: string, today: CivilDate): string {
  const day = localToday(new Date(instant));
  if (day === today) return "aujourd’hui";
  if (day === addDays(today, -1)) return "hier";
  return formatDay(day, today, "medium");
}

const FOOT: Record<TodoStatus, string | null> = {
  open: null,
  waiting: "En attente depuis",
  done: "Fait",
};

/**
 * Saves what is being typed. Safari leaves the focus in the field when a button
 * is pressed: written after the deletion, the text would be a conflict.
 */
function leaveField(): void {
  const { activeElement } = document;
  if (activeElement?.matches("textarea")) (activeElement as HTMLElement).blur();
}

function Panel({ item }: { item: PlacedTodo }) {
  const { todo, space, project } = item;
  const { id } = todo;
  const today = useToday();
  const pathname = usePathname();
  const projects = useProjects();
  const actions = useTodoActions(today);
  const panel = useRef<HTMLElement>(null);

  // Layout effects: no key is lost between the panel and its listener.
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, [id]);
  // Not this one: on mobile, the list takes no focus until the panel is gone.
  useEffect(
    () => () => {
      // Another todo took its place: the focus stays in the panel.
      if (!isTodoOpen()) titleButtonOf(id)?.focus({ preventScroll: true });
    },
    [id],
  );

  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // What is over the detail closes first.
      if (hasOpenPanel()) return;
      const { activeElement } = document;
      if (activeElement?.matches("textarea")) {
        (activeElement as HTMLElement).blur();
        panel.current?.focus({ preventScroll: true });
      } else {
        closeTodo();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const setStatus = (status: TodoStatus) => {
    leaveField();
    actions.setStatus(todo, status);
    if (status === "done") closeTodo();
  };
  const isOpen = todo.status === "open";
  const { plannedOn, dueOn } = todo;
  const day = (date: CivilDate) =>
    `${formatDay(date, today, "medium")}${isOpen && date < today ? ", en retard" : ""}`;
  const screen = SIDEBAR_SCREENS.find((entry) => isCurrent(entry, pathname));
  const since = FOOT[todo.status];

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label="Détail du todo"
      data-detail
      // While the note is written on mobile, it covers the other fields.
      className="z-12 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[calc(0.75rem+env(safe-area-inset-bottom))] outline-none *:flex-none max-lg:fixed max-lg:inset-0 max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:px-[env(safe-area-inset-left)] lg:sticky lg:top-0 lg:ml-auto lg:h-dvh lg:w-[clamp(25rem,31.25vw,42rem)] lg:flex-none lg:overflow-y-auto lg:border-l lg:border-border lg:pb-4 max-lg:[&:has(>[data-writing])>:not([data-writing])]:invisible"
    >
      <header className="flex items-center justify-between p-1 lg:min-h-14 lg:px-3 lg:py-0">
        <button
          type="button"
          onClick={closeTodo}
          className="flex min-h-11 items-center gap-1.5 rounded-md px-3 text-[0.9375rem] font-semibold text-muted-foreground hover:bg-accent lg:hidden"
        >
          <ArrowLeft aria-hidden="true" className="size-5 stroke-[1.75]" />
          {screen?.label ?? "Retour"}
        </button>
        <button
          type="button"
          aria-label="Fermer le détail"
          onClick={closeTodo}
          className={cn(ICON_BUTTON, "max-lg:hidden")}
        >
          <X aria-hidden="true" className="size-4.25 stroke-[1.75]" />
        </button>
        <button
          type="button"
          aria-label="Supprimer le todo"
          onClick={() => {
            leaveField();
            actions.remove(todo);
            closeTodo();
          }}
          className={ICON_BUTTON}
        >
          <Trash2
            aria-hidden="true"
            className="size-5 stroke-[1.75] lg:size-4.25"
          />
        </button>
      </header>

      <TitleField
        title={todo.title}
        unsaved={typedTextOf(id, "title")?.text}
        onType={(title) => keepTypedText(todo, "title", title)}
        onSave={(title) => actions.saveText(todo, "title", title)}
        onEnd={() => endTyping(id, "title")}
      />

      <fieldset className={cn(CHOICES, "mx-4 mb-2")}>
        <legend className="sr-only">État</legend>
        {STATES.map(({ status, label, icon: Icon }) => (
          <label
            key={status}
            className={cn(
              CHOICE,
              "flex-1 text-[0.9375rem] lg:min-h-8 lg:text-[0.8125rem]",
            )}
          >
            <input
              type="radio"
              name="status"
              className="sr-only"
              checked={todo.status === status}
              onChange={() => setStatus(status)}
            />
            {Icon === undefined ? null : (
              <Icon aria-hidden="true" className="size-4 stroke-[1.75]" />
            )}
            {label}
          </label>
        ))}
      </fieldset>

      <PostponeMenu
        title="Prévu le"
        detail={todo.title}
        today={today}
        plannedOn={plannedOn}
        onPostpone={(date) => actions.postpone([todo], date)}
        alignOffset={MENU_INSET}
        triggerClassName={FIELD_BUTTON}
      >
        <FieldLabel icon={Sun} name="Prévu le" />
        <FieldValue isLate={isOpen && plannedOn !== null && plannedOn < today}>
          {plannedOn === null ? null : day(plannedOn)}
        </FieldValue>
      </PostponeMenu>
      <PostponeMenu
        title="Échéance"
        detail={todo.title}
        today={today}
        plannedOn={dueOn}
        onPostpone={(date) => actions.setDue(todo, date)}
        alignOffset={MENU_INSET}
        triggerClassName={FIELD_BUTTON}
      >
        <FieldLabel icon={Flag} name="Échéance" />
        <FieldValue
          isLate={todo.status !== "done" && dueOn !== null && dueOn <= today}
        >
          {dueOn === null ? null : day(dueOn)}
        </FieldValue>
      </PostponeMenu>
      <PriorityMenu
        current={todo.priority}
        onSelect={(priority) => actions.setPriority(item, priority)}
        triggerClassName={FIELD_BUTTON}
      >
        <FieldLabel icon={ChevronsUp} name="Priorité" />
        <FieldValue>
          {todo.priority === null ? null : (
            <PriorityMark priority={todo.priority} />
          )}
        </FieldValue>
      </PriorityMenu>
      <div className={FIELD}>
        <FieldLabel icon={Inbox} name="Espace" />
        <SpacePicker
          value={space}
          onChange={(next) => actions.moveToSpace(item, next)}
        />
      </div>
      <ProjectMenu
        projects={ownSpaceFirst(listProjects(projects), space)}
        current={project}
        onSelect={(next) => actions.moveToProject(item, next)}
        triggerClassName={FIELD_BUTTON}
      >
        <FieldLabel icon={Folder} name="Projet" />
        <FieldValue>{project?.name ?? null}</FieldValue>
      </ProjectMenu>

      <NoteField
        title={todo.title}
        note={todo.note ?? ""}
        unsaved={typedTextOf(id, "note")?.text}
        onType={(note) => keepTypedText(todo, "note", note)}
        onSave={(note) => actions.saveText(todo, "note", note)}
        onEnd={() => endTyping(id, "note")}
        onTask={(position, isDone) => actions.setTask(todo, position, isDone)}
      />
      <p className="px-4 text-[0.8125rem]/4.5 text-muted-foreground">
        {since === null ? null : `${since} ${dayOf(todo.statusAt, today)}. `}
        Noté {dayOf(todo.notedAt, today)}.
      </p>
    </section>
  );
}
