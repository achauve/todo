import { addDays, weekdayOf } from "@/lib/dates/civil-date";
import type { CaptureDraft } from "@/lib/local-db/capture-store";
import type { PlaceChoice } from "@/lib/local-db/gestures";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Priority, Project, Space } from "@/lib/model/schema";

import { parseTitle, type TitleMatch } from "./parse-title";

export const EMPTY_DRAFT: CaptureDraft = {
  title: "",
  ignored: [],
  dueOn: null,
  space: null,
  projectId: null,
};

/** « Semaine prochaine » is next Monday, as everywhere. */
export const nextMonday = (today: CivilDate): CivilDate =>
  addDays(today, 8 - weekdayOf(today));

export interface DraftContext {
  today: CivilDate;
  /** Planned day when the person chose none: it depends on the screen. */
  startDate: CivilDate | null;
  startSpace: Space;
  /** The one of the filter, when the person chose none. */
  startPriority: Priority | null;
  /** The project whose screen is open: the todo goes there. */
  startProjectId: string | null;
  /** Undefined until the local database has answered. */
  projects: ReadonlyMap<string, Project> | undefined;
}

export interface ReadDraft {
  /** The title of the todo, without the words read in it. */
  title: string;
  matches: TitleMatch[];
  plannedOn: CivilDate | null;
  dueOn: CivilDate | null;
  priority: Priority | null;
  space: Space;
  project: Project | null;
  place: PlaceChoice;
}

/**
 * The todo that a draft gives. What is read in the title wins over the
 * buttons: pressing one refuses the words first (`chooseDate`).
 */
export function readDraft(
  draft: CaptureDraft,
  {
    today,
    startDate,
    startSpace,
    startPriority,
    startProjectId,
    projects,
  }: DraftContext,
): ReadDraft {
  const parsed = parseTitle(draft.title, today, {
    ignored: draft.ignored,
  });
  // A space alone is a choice too: « Sans projet ».
  const projectId =
    draft.projectId ?? (draft.space === null ? startProjectId : null);
  const known = projectId === null ? undefined : projects?.get(projectId);
  // Deleted or archived since the draft was typed: no longer a choice.
  const project =
    known !== undefined && known.deletedAt === null && !known.archived
      ? known
      : null;
  const space = project?.space ?? draft.space ?? startSpace;
  const isUnread = projects === undefined && projectId !== null;
  return {
    title: parsed.title,
    matches: parsed.matches,
    plannedOn:
      parsed.plannedOn ??
      (draft.plannedOn === undefined ? startDate : draft.plannedOn),
    dueOn: parsed.dueOn ?? draft.dueOn,
    priority:
      parsed.priority ??
      (draft.priority === undefined ? startPriority : draft.priority),
    space,
    project,
    place: isUnread
      ? { projectId }
      : project
        ? { projectId: project.id }
        : { space },
  };
}

/** Leaves these words in the title, for this todo. */
export const ignoreMatches = (
  draft: CaptureDraft,
  matches: readonly TitleMatch[],
): CaptureDraft => ({
  ...draft,
  ignored: [...draft.ignored, ...matches.map(({ text }) => text)],
});

const ignoreKind = (
  draft: CaptureDraft,
  { matches }: ReadDraft,
  kind: TitleMatch["kind"],
): CaptureDraft =>
  ignoreMatches(
    draft,
    matches.filter((match) => match.kind === kind),
  );

/**
 * A date pressed: it takes the place of the one read in the title, and comes
 * off when it was chosen already.
 */
export function chooseDate(
  draft: CaptureDraft,
  read: ReadDraft,
  kind: "planned" | "due",
  date: CivilDate,
): CaptureDraft {
  const next = ignoreKind(draft, read, kind);
  const current = kind === "planned" ? read.plannedOn : read.dueOn;
  const chosen = current === date ? null : date;
  return kind === "planned"
    ? { ...next, plannedOn: chosen }
    : { ...next, dueOn: chosen };
}

/**
 * A priority chosen in the list takes the place of the one in the title. Kept
 * even when it is the one of the filter, which may change before the todo is
 * added.
 */
export const choosePriority = (
  draft: CaptureDraft,
  read: ReadDraft,
  priority: Priority | null,
): CaptureDraft =>
  priority === read.priority &&
  read.matches.some((match) => match.kind === "priority")
    ? draft
    : { ...ignoreKind(draft, read, "priority"), priority };

/** The other space takes the project off. */
export const chooseSpace = (
  draft: CaptureDraft,
  read: ReadDraft,
  space: Space,
): CaptureDraft => ({
  ...draft,
  space,
  projectId:
    read.space === space ? (read.project?.id ?? draft.projectId) : null,
});

/** A project gives its space, which stays once the project is taken off. */
export const chooseProject = (
  draft: CaptureDraft,
  read: ReadDraft,
  project: Project | null,
): CaptureDraft => ({
  ...draft,
  space: project?.space ?? read.space,
  projectId: project?.id ?? null,
});
