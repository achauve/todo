import { formatDay, formatPastDay } from "@/lib/dates/format";
import { addDays } from "@/lib/dates/civil-date";
import { localToday } from "@/lib/dates/use-today";
import type { Conflict, Version } from "@/lib/local-db/conflicts";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Project, Space, Todo } from "@/lib/model/schema";

const SPACE_NAMES: Record<Space, string> = { pro: "Pro", perso: "Perso" };

export const nameOf = ({ row }: Version): string =>
  "title" in row ? row.title : row.name;

export const versionsOf = ({ inPlace, setAside }: Conflict): Version[] =>
  inPlace === null ? setAside : [inPlace, ...setAside];

export interface Field {
  label: string;
  value: string;
  /** The versions do not have the same one. */
  isDifferent: boolean;
}

/** `text` gives null for what a version does not have. */
interface Column {
  label: string;
  text: (version: Version) => string | null;
  /** Said when another version has it, and this one does not. */
  none?: string;
}

const todoColumn =
  (read: (todo: Todo) => string | null) =>
  ({ row }: Version) =>
    "title" in row ? read(row) : null;
const projectColumn =
  (read: (project: Project) => string | null) =>
  ({ row }: Version) =>
    "title" in row ? null : read(row);

function columnsOf(
  { table }: Conflict,
  versions: Version[],
  today: CivilDate,
): Column[] {
  const day = (date: CivilDate | null) =>
    date === null ? null : formatDay(date, today, "medium");
  const isShared = (read: (version: Version) => unknown) =>
    new Set(versions.map(read)).size === 1;
  const space: Column = {
    label: "Espace",
    text: (version) =>
      version.space === null ? null : SPACE_NAMES[version.space],
  };
  // The space goes without saying: the title has its shape.
  const spaces = isShared((version) => version.space) ? [] : [space];
  if (table === "projects") {
    return [
      { label: "Nom", text: nameOf },
      ...spaces,
      ...(isShared(projectColumn(({ archived }) => String(archived)))
        ? []
        : [
            {
              label: "Archivé",
              text: projectColumn(({ archived }) => (archived ? "Oui" : "Non")),
            },
          ]),
    ];
  }
  const priority = todoColumn((todo) => todo.priority);
  return [
    { label: "Titre", text: nameOf },
    { label: "Note", text: todoColumn(({ note }) => note), none: "Aucune" },
    ...spaces,
    {
      label: "Projet",
      text: ({ project }) => project?.name ?? null,
      none: "Aucun",
    },
    {
      label: "Prévu le",
      text: todoColumn(({ plannedOn }) => day(plannedOn)),
      none: "Aucune date",
    },
    {
      label: "Échéance",
      text: todoColumn(({ dueOn }) => day(dueOn)),
      none: "Aucune",
    },
    ...(isShared(priority)
      ? []
      : [{ label: "Priorité", text: priority, none: "Aucune" }]),
  ];
}

/** The lines of every version, in the order of `versionsOf`. */
export function fieldsOf(conflict: Conflict, today: CivilDate): Field[][] {
  const versions = versionsOf(conflict);
  const columns = columnsOf(conflict, versions, today)
    .map((column) => ({ ...column, texts: versions.map(column.text) }))
    .filter(({ texts }) => texts.some((text) => text !== null));
  return versions.map((_, index) =>
    columns.map(({ label, none = "", texts }) => ({
      label,
      value: texts[index] ?? none,
      isDifferent: new Set(texts).size > 1,
    })),
  );
}

/** « hier à 19:42 », « mardi 12 janvier à 11:20 ». */
function formatMoment(time: string, today: CivilDate): string {
  const moment = new Date(time);
  const date = localToday(moment);
  const day =
    date >= addDays(today, -1) && date <= today
      ? formatPastDay(date, today)
      : formatDay(date, today);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${day} à ${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}

/** When a version was written, or what is known of it. */
export function whenText({ row }: Version, today: CivilDate): string | null {
  if (row.conflictKind === "delete" && row.conflictAt !== null) {
    return `Supprimée d’un côté ${formatMoment(row.conflictAt, today)}`;
  }
  const time = row.conflictAt ?? row.updatedAt;
  return time === null ? null : `Modifiée ${formatMoment(time, today)}`;
}

/** What happened, under the name. */
export function kindText(conflict: Conflict): string {
  const versions = versionsOf(conflict);
  const isProject = conflict.table === "projects";
  const what = isProject ? "Projet" : "Todo";
  if (versions.length === 1) {
    return `${what} supprimé d’un côté, modifié de l’autre`;
  }
  const times = versions.length === 2 ? "deux fois" : "plusieurs fois";
  if (!isProject) return `${what} modifié ${times}`;
  const verb = isRenamed(conflict) ? "renommé" : "modifié";
  const help =
    conflict.inPlace === null
      ? ""
      : ". Les todos sont dans le projet en place et y restent.";
  return `${what} ${verb} ${times}${help}`;
}

/** Whether only the name of a project is at stake. */
export const isRenamed = (conflict: Conflict): boolean =>
  conflict.table === "projects" &&
  fieldsOf(conflict, localToday()).every((fields) => fields.length === 1);

/** Two projects of one space cannot have the same name: one has to go. */
export function canKeepAll(conflict: Conflict): boolean {
  if (conflict.table === "todos") return true;
  const keys = versionsOf(conflict).map(
    (version) => `${version.space} ${nameOf(version).toLowerCase()}`,
  );
  return new Set(keys).size === keys.length;
}
