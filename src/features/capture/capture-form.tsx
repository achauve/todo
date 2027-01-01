"use client";

import { CalendarDays, Check, ChevronsUp, Flag, Folder, X } from "lucide-react";
import {
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { SpaceShape } from "@/components/app-shell/space-shape";
import { DateCalendar } from "@/components/date-calendar";
import { Button } from "@/components/ui/button";
import {
  NoPriorityMark,
  PRIORITY_HINTS,
  PriorityMark,
} from "@/features/todos/priority-mark";
import { hiddenText, hidingOnScreen } from "@/features/todos/screen-filters";
import { addDays } from "@/lib/dates/civil-date";
import { formatDay, relativeDay } from "@/lib/dates/format";
import { addCaptured, undoCaptured } from "@/lib/local-db/capture";
import { updateCapture, type CaptureDraft } from "@/lib/local-db/capture-store";
import { getLocalDb } from "@/lib/local-db/db";
import { listProjects } from "@/lib/local-db/use-projects";
import type { CivilDate } from "@/lib/model/civil-date";
import {
  PRIORITIES,
  SPACES,
  TITLE_MAX_LENGTH,
  type Priority,
  type Project,
  type Space,
} from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import type { TitleMatch } from "./parse-title";
import {
  chooseDate,
  choosePriority,
  chooseProject,
  chooseSpace,
  EMPTY_DRAFT,
  ignoreMatches,
  nextMonday,
  readDraft,
  type DraftContext,
  type ReadDraft,
} from "./read-draft";
import { TitleField } from "./title-field";

/** What is open under the fields, in the place of the keyboard. */
export type Picker = "planned" | "due" | "priority" | "project";

const SPACE_LABELS: Record<Space, string> = { pro: "Pro", perso: "Perso" };

const PICK =
  "inline-flex min-h-11 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-md border border-input px-2 text-sm font-medium whitespace-nowrap hover:bg-accent aria-expanded:outline-1 aria-expanded:outline-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-primary-foreground lg:min-h-8 lg:flex-none lg:px-2.5 lg:text-[0.8125rem]";
// A long date, or an iPhone of 320 px: what does not fit goes to the next line.
const PICKS = "flex flex-wrap gap-1.5 px-3 pb-2 lg:px-4";
/** Without its icon on mobile, where the priority needs the room. */
const BARE_ICON = "size-4 flex-none max-lg:hidden";
const NOTICE =
  "mx-3 mb-2 flex min-h-11 items-center gap-2 rounded-md py-1 pl-2.5 text-sm/4.5 lg:mx-4 lg:mb-2.5 lg:min-h-8";
const NOTICE_BUTTON =
  "min-h-11 flex-none px-3 font-semibold underline underline-offset-3 lg:min-h-8";

/** Pressed with the mouse or a finger, a button leaves the focus, and so the
 * keyboard of the iPhone, to the title. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

interface Added {
  id: string;
  text: string;
  draft: CaptureDraft;
}

export function CaptureForm({
  title: field,
  picker,
  onPickerChange,
  draft: current,
  context,
}: {
  title: RefObject<HTMLTextAreaElement | null>;
  picker: Picker | null;
  onPickerChange: (picker: Picker | null) => void;
  draft: CaptureDraft | null;
  context: DraftContext;
}) {
  const [added, setAdded] = useState<Added | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const { today, projects } = context;
  const draft = current ?? EMPTY_DRAFT;
  const read = readDraft(draft, context);
  const isTooLong = read.title.length > TITLE_MAX_LENGTH;
  const canAdd = read.title !== "" && !isTooLong;

  const change = (next: CaptureDraft) =>
    setHasFailed(!updateCapture({ draft: next }));
  const focusTitle = () => field.current?.focus();
  const choose = (next: CaptureDraft) => {
    change(next);
    onPickerChange(null);
    focusTitle();
  };
  const toggle = (which: Picker) =>
    onPickerChange(picker === which ? null : which);

  const submit = async () => {
    if (!canAdd) return;
    const { id, done } = addCaptured(getLocalDb(), {
      todo: {
        title: read.title,
        place: read.place,
        plannedOn: read.plannedOn,
        dueOn: read.dueOn,
        priority: read.priority,
      },
      space: read.space,
      draft,
    });
    setAdded(null);
    onPickerChange(null);
    focusTitle();
    const isDone = await done;
    setHasFailed(!isDone);
    if (isDone) setAdded({ id, text: addedText(read, today), draft });
  };

  const undo = async ({ id, draft: typed }: Added) => {
    setAdded(null);
    focusTitle();
    try {
      await undoCaptured(getLocalDb(), id, typed);
    } catch {
      setHasFailed(true);
    }
  };

  const MatchIcon = MATCH_ICONS[read.matches[0]?.kind ?? "planned"];
  const shortcuts = [
    { label: "Aujourd’hui", date: today },
    { label: "Demain", date: addDays(today, 1) },
    {
      label: "Sem. prochaine",
      name: "Semaine prochaine",
      date: nextMonday(today),
    },
  ];
  // On a Sunday, « Demain » is next Monday too: the first one is marked.
  const pressed = shortcuts.find(({ date }) => date === read.plannedOn);
  const otherDate = pressed === undefined ? read.plannedOn : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-start gap-2 pt-2.5 pr-3 pb-1.5 pl-4 lg:pt-3 lg:pb-2">
        <TitleField
          field={field}
          value={draft.title}
          matches={read.matches}
          onChange={(title) => change({ ...draft, title })}
          onSubmit={submit}
        />
        <Button
          type="submit"
          disabled={!canAdd}
          onMouseDown={keepFocus}
          className="flex-none lg:mt-0.75"
        >
          Ajouter
        </Button>
      </div>

      <div role="status">
        {read.matches.length === 0 ? null : (
          <Notice
            icon={<MatchIcon aria-hidden="true" className="size-4 flex-none" />}
            text={read.matches
              .map((match) => matchText(match, today))
              .join(". ")}
            action="Ignorer"
            actionLabel={`Ignorer ${WORDS.format(read.matches.map(({ text }) => `« ${text} »`))}`}
            onAction={() => {
              change(ignoreMatches(draft, read.matches));
              focusTitle();
            }}
            className="bg-secondary"
          />
        )}
        {added !== null && read.matches.length === 0 ? (
          <Notice
            icon={
              <Check
                aria-hidden="true"
                className="size-4 flex-none text-perso"
              />
            }
            text={added.text}
            action="Annuler"
            onAction={() => void undo(added)}
          />
        ) : null}
        {isTooLong ? (
          <p className="px-4 pb-2 text-sm text-destructive">
            Titre trop long : {read.title.length} caractères sur{" "}
            {TITLE_MAX_LENGTH} au plus.
          </p>
        ) : null}
        {hasFailed ? (
          <p className="px-4 pb-2 text-sm text-destructive">
            L’appareil n’a pas pu enregistrer. Gardez cette fenêtre ouverte et
            réessayez.
          </p>
        ) : null}
      </div>

      <div role="group" aria-label="Prévu le" className={PICKS}>
        {shortcuts.map(({ label, name, date }) => (
          <button
            key={label}
            type="button"
            aria-label={name}
            aria-pressed={pressed?.label === label}
            onMouseDown={keepFocus}
            onClick={() => {
              change(chooseDate(draft, read, "planned", date));
              onPickerChange(null);
            }}
            className={PICK}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-label={
            otherDate === null
              ? "Choisir une date"
              : `Prévu ${formatDay(otherDate, today)}`
          }
          aria-pressed={otherDate !== null}
          aria-expanded={picker === "planned"}
          onClick={() => toggle("planned")}
          className={cn(PICK, otherDate === null && "flex-[0_0_2.75rem]")}
        >
          <CalendarDays aria-hidden="true" className="size-4 flex-none" />
          {otherDate === null ? null : formatDay(otherDate, today, "compact")}
        </button>
      </div>

      <div className={PICKS}>
        <fieldset className="flex flex-none rounded-lg bg-secondary p-px">
          <legend className="sr-only">Espace</legend>
          {SPACES.map((space) => (
            <label
              key={space}
              onMouseDown={keepFocus}
              className="flex min-h-11 items-center gap-1.5 rounded-md border border-transparent px-2 text-sm font-medium text-muted-foreground has-checked:border-input has-checked:bg-background has-checked:font-semibold has-checked:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring lg:min-h-7.5 lg:px-2.5 lg:text-[0.8125rem]"
            >
              <input
                type="radio"
                name="space"
                className="sr-only"
                checked={read.space === space}
                onChange={() => change(chooseSpace(draft, read, space))}
              />
              <SpaceShape space={space} isFilled={read.space === space} />
              {SPACE_LABELS[space]}
            </label>
          ))}
        </fieldset>
        {read.project === null ? (
          <button
            type="button"
            aria-expanded={picker === "project"}
            onClick={() => toggle("project")}
            className={PICK}
          >
            <Folder aria-hidden="true" className={BARE_ICON} />
            Projet
          </button>
        ) : null}
        <button
          type="button"
          aria-label={
            read.dueOn === null
              ? "Échéance"
              : `Échéance ${formatDay(read.dueOn, today)}`
          }
          aria-pressed={read.dueOn !== null}
          aria-expanded={picker === "due"}
          onClick={() => toggle("due")}
          className={cn(PICK, "shrink-0")}
        >
          <Flag
            aria-hidden="true"
            className={read.dueOn === null ? BARE_ICON : "size-4 flex-none"}
          />
          {read.dueOn === null
            ? "Échéance"
            : formatDay(read.dueOn, today, "compact")}
        </button>
        <button
          type="button"
          aria-label={`Priorité : ${read.priority ?? "aucune"}`}
          aria-expanded={picker === "priority"}
          onClick={() => toggle("priority")}
          className={cn(PICK, "max-lg:flex-[0_0_2.75rem] max-lg:px-0")}
        >
          {read.priority === null ? (
            <NoPriorityMark />
          ) : (
            <PriorityMark priority={read.priority} />
          )}
          <span className="max-lg:hidden">Priorité</span>
        </button>
        {read.project === null ? null : (
          // On its own line on mobile, where its name is never cut.
          <button
            type="button"
            aria-label={`Projet : ${read.project.name}`}
            aria-expanded={picker === "project"}
            onClick={() => toggle("project")}
            className={cn(
              PICK,
              "basis-full justify-start px-3 py-1.5 text-left whitespace-normal lg:flex-initial lg:py-0.5",
            )}
          >
            <Folder aria-hidden="true" className="size-4 flex-none" />
            <span className="min-w-0 wrap-anywhere">{read.project.name}</span>
          </button>
        )}
      </div>

      {picker === null ? null : (
        <div className="border-t border-border lg:max-h-96 lg:overflow-y-auto">
          {picker === "project" ? (
            <ProjectPicker
              projects={projects}
              value={read.project}
              onSelect={(project) =>
                choose(chooseProject(draft, read, project))
              }
            />
          ) : picker === "priority" ? (
            <PriorityPicker
              value={read.priority}
              onSelect={(priority) =>
                choose(choosePriority(draft, read, priority))
              }
            />
          ) : (
            <DatePicker
              key={picker}
              kind={picker}
              value={picker === "planned" ? read.plannedOn : read.dueOn}
              today={today}
              onSelect={(date) => choose(chooseDate(draft, read, picker, date))}
            />
          )}
        </div>
      )}

      <p
        aria-hidden="true"
        className="hidden gap-5 border-t border-border bg-muted px-4 py-2 text-[0.8125rem] text-muted-foreground lg:flex"
      >
        <Hint keyName="Entrée">Ajouter</Hint>
        <Hint keyName="Tab">Champ suivant</Hint>
        <Hint keyName="Échap">Fermer</Hint>
      </p>
    </form>
  );
}

const MATCH_ICONS = {
  planned: CalendarDays,
  due: Flag,
  priority: ChevronsUp,
} as const;

const WORDS = new Intl.ListFormat("fr");

const matchText = (match: TitleMatch, today: CivilDate): string => {
  if (match.kind === "priority") return `Priorité\u00a0${match.priority}`;
  const { kind, date } = match;
  if (kind === "due") return `Échéance ${formatDay(date, today)}`;
  const relative = relativeDay(date, today);
  return relative === null
    ? `Prévu ${formatDay(date, today)}`
    : `Prévu ${relative}, ${formatDay(date, today, "medium")}`;
};

function addedText(
  { title, plannedOn, dueOn, priority, space }: ReadDraft,
  today: CivilDate,
): string {
  const parts = ["Ajouté"];
  // First, what makes the filters hide it.
  const hiding = hidingOnScreen({ space, todo: { priority } });
  const reasons = [
    hiding.includes("space") ? `en ${SPACE_LABELS[space]}` : null,
    hiding.includes("priorities")
      ? priority === null
        ? "sans priorité"
        : `en ${priority}`
      : null,
  ].filter((reason) => reason !== null);
  if (reasons.length > 0) parts.push(` ${reasons.join(" et ")}`);
  if (plannedOn !== null) {
    parts.push(
      ` pour ${relativeDay(plannedOn, today) ?? formatDay(plannedOn, today)}`,
    );
  }
  if (dueOn !== null) parts.push(`, échéance ${formatDay(dueOn, today)}`);
  parts.push(hiddenText(hiding));
  return `${parts.join("")} : ${title}`;
}

function Notice({
  icon,
  text,
  action,
  actionLabel,
  onAction,
  className,
}: {
  icon: ReactNode;
  text: string;
  action: string;
  actionLabel?: string;
  onAction: () => void;
  className?: string;
}) {
  return (
    <div className={cn(NOTICE, className)}>
      {icon}
      <span className="line-clamp-3 min-w-0 flex-1 break-words">{text}</span>
      <button
        type="button"
        aria-label={actionLabel}
        onMouseDown={keepFocus}
        onClick={onAction}
        className={NOTICE_BUTTON}
      >
        {action}
      </button>
    </div>
  );
}

const PICKER_TITLE =
  "px-4 pt-2.5 pb-1 text-[0.8125rem]/4.5 font-medium text-muted-foreground";
const NONE_ICON = "size-5 flex-none text-muted-foreground lg:size-4.25";

function DatePicker({
  kind,
  value,
  today,
  onSelect,
}: {
  kind: "planned" | "due";
  value: CivilDate | null;
  today: CivilDate;
  onSelect: (date: CivilDate) => void;
}) {
  return (
    <div
      role="group"
      aria-label={kind === "planned" ? "Prévu le" : "Échéance"}
      className="px-3 py-1 lg:w-76 lg:px-4 lg:py-1.5"
    >
      <DateCalendar value={value} today={today} onSelect={onSelect} autoFocus />
      {value === null ? null : (
        <Button
          variant="ghost"
          onClick={() => onSelect(value)}
          className="w-full"
        >
          {kind === "planned" ? "Retirer la date" : "Retirer l’échéance"}
        </Button>
      )}
    </div>
  );
}

function ProjectPicker({
  projects,
  value,
  onSelect,
}: {
  projects: ReadonlyMap<string, Project> | undefined;
  value: Project | null;
  onSelect: (project: Project | null) => void;
}) {
  const choices = listProjects(projects);
  return (
    <div
      role="group"
      aria-label="Projet"
      className="h-68 overflow-y-auto pb-2 lg:h-auto lg:overflow-visible"
    >
      <Option
        icon={<X aria-hidden="true" className={NONE_ICON} />}
        isChosen={value === null}
        onSelect={() => onSelect(null)}
      >
        Sans projet
      </Option>
      {SPACES.map((space) => {
        const inSpace = choices.filter((project) => project.space === space);
        return inSpace.length === 0 ? null : (
          <section key={space} aria-label={SPACE_LABELS[space]}>
            <h3 className={PICKER_TITLE}>{SPACE_LABELS[space]}</h3>
            {inSpace.map((project) => (
              <Option
                key={project.id}
                icon={
                  <SpaceShape
                    space={space}
                    isFilled={project.id === value?.id}
                    className="mx-1"
                  />
                }
                isChosen={project.id === value?.id}
                onSelect={() => onSelect(project)}
              >
                {project.name}
              </Option>
            ))}
          </section>
        );
      })}
      {projects !== undefined && choices.length === 0 ? (
        <p className="px-4 pt-2 text-sm text-muted-foreground">
          Aucun projet pour le moment.
        </p>
      ) : null}
    </div>
  );
}

function PriorityPicker({
  value,
  onSelect,
}: {
  value: Priority | null;
  onSelect: (priority: Priority | null) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Priorité"
      className="h-68 overflow-y-auto lg:h-auto lg:overflow-visible"
    >
      <h3 className={PICKER_TITLE}>Priorité</h3>
      {PRIORITIES.map((priority) => (
        <Option
          key={priority}
          icon={<PriorityMark priority={priority} />}
          isChosen={priority === value}
          onSelect={() => onSelect(priority)}
        >
          {PRIORITY_HINTS[priority]}
        </Option>
      ))}
      <Option
        icon={<X aria-hidden="true" className={cn(NONE_ICON, "mx-1")} />}
        isChosen={value === null}
        onSelect={() => onSelect(null)}
        className="border-t border-border"
      >
        Sans priorité
      </Option>
    </div>
  );
}

function Option({
  icon,
  isChosen,
  onSelect,
  className,
  children,
}: {
  icon: ReactNode;
  isChosen: boolean;
  onSelect: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={isChosen}
      // The list opens on what is chosen.
      autoFocus={isChosen}
      onClick={onSelect}
      className={cn(
        "flex min-h-11 w-full items-center gap-3 px-4 text-left hover:bg-accent aria-pressed:bg-accent lg:min-h-8",
        className,
      )}
    >
      {icon} <span className="min-w-0 flex-1 truncate">{children}</span>
      {isChosen ? (
        <Check
          aria-hidden="true"
          className="size-4 flex-none text-muted-foreground"
        />
      ) : null}
    </button>
  );
}

function Hint({ keyName, children }: { keyName: string; children: ReactNode }) {
  return (
    <span>
      <kbd className="mr-1 inline-block min-w-5 rounded-sm border border-border bg-background px-1.25 text-center font-sans text-xs/4.5 font-medium">
        {keyName}
      </kbd>
      {children}
    </span>
  );
}
