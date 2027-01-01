/**
 * Rows for the tests of the model. The same cases go through Zod and through
 * Postgres, which must give the same verdict.
 */
import { newId } from "./ids";
import {
  CONFLICT_KINDS,
  PRIORITIES,
  SPACES,
  TODO_STATUSES,
  newRowDefaults,
  type Project,
  type Todo,
} from "./schema";
import type { TableName } from "./tables";

const NOW = "2026-12-31T18:42:00.000Z";

export function sampleProject(changes: Partial<Project> = {}): Project {
  return {
    ...newRowDefaults(),
    id: newId(),
    name: "Déménagement",
    space: "perso",
    archived: false,
    ...changes,
  };
}

export function sampleTodo(changes: Partial<Todo> = {}): Todo {
  return {
    ...newRowDefaults(),
    id: newId(),
    title: "Appeler Paul",
    note: null,
    space: "pro",
    projectId: null,
    plannedOn: null,
    dueOn: null,
    priority: null,
    status: "open",
    statusAt: NOW,
    notedAt: NOW,
    ...changes,
  };
}

export interface Case {
  name: string;
  table: TableName;
  changes: Record<string, unknown>;
  valid: boolean;
}

/** `ORIGINAL` and `PROJECT` name rows that the Postgres test inserts first. */
export const PROJECT = "11111111-1111-4111-8111-111111111111";
export const ORIGINAL = {
  projects: PROJECT,
  todos: "22222222-2222-4222-8222-222222222222",
} as const satisfies Record<TableName, string>;

const valid = (table: TableName, name: string, changes: Case["changes"]) => ({
  name,
  table,
  changes,
  valid: true,
});
const invalid = (table: TableName, name: string, changes: Case["changes"]) => ({
  name,
  table,
  changes,
  valid: false,
});

const conflicts = (table: TableName): Case[] => [
  // Every value of a closed list, so that one added to Zod alone is refused by
  // Postgres here. Only a copy ("edit") has an original.
  ...CONFLICT_KINDS.map((conflictKind) =>
    valid(table, `the conflict "${conflictKind}"`, {
      conflictKind,
      conflictOf: conflictKind === "edit" ? ORIGINAL[table] : null,
      conflictAt: NOW,
    }),
  ),
  invalid(table, "a copy without original", {
    conflictKind: "edit",
    conflictAt: NOW,
  }),
  invalid(table, "a deletion conflict with an original", {
    conflictKind: "delete",
    conflictOf: ORIGINAL[table],
    conflictAt: NOW,
  }),
  invalid(table, "a conflict without a time", { conflictKind: "delete" }),
  invalid(table, "an original without a conflict", {
    conflictOf: ORIGINAL[table],
  }),
  invalid(table, "an unknown kind of conflict", {
    conflictKind: "other",
    conflictAt: NOW,
  }),
  valid(table, "a deleted row", { deletedAt: NOW }),
  invalid(table, "an identifier that is not a UUID", { id: "42" }),
];

export const CASES: Case[] = [
  ...conflicts("projects"),
  ...SPACES.map((space) =>
    valid("projects", `the space "${space}"`, { space }),
  ),
  valid("projects", "an archived project", { archived: true }),
  valid("projects", "the longest name", { name: "x".repeat(120) }),
  invalid("projects", "a name too long", { name: "x".repeat(121) }),
  invalid("projects", "a blank name", { name: "   " }),
  invalid("projects", "no space", { space: null }),
  invalid("projects", "an unknown space", { space: "work" }),

  ...conflicts("todos"),
  ...SPACES.map((space) => valid("todos", `the space "${space}"`, { space })),
  valid("todos", "a project instead of a space", {
    space: null,
    projectId: PROJECT,
  }),
  invalid("todos", "a project and a space", { projectId: PROJECT }),
  invalid("todos", "neither project nor space", { space: null }),
  invalid("todos", "an unknown space", { space: "work" }),
  valid("todos", "the longest title", { title: "x".repeat(300) }),
  invalid("todos", "a title too long", { title: "x".repeat(301) }),
  invalid("todos", "a blank title", { title: "  " }),
  invalid("todos", "a null character in the title", { title: "a\0b" }),
  valid("todos", "half an emoji in the title", { title: "Paul \ud83d" }),
  valid("todos", "half an emoji in the note", { note: "\ude00 Paul" }),
  valid("todos", "a note on several lines", { note: "Voir :\nhttps://a.test" }),
  valid("todos", "the longest note", { note: "x".repeat(10_000) }),
  invalid("todos", "a note too long", { note: "x".repeat(10_001) }),
  invalid("todos", "an empty note", { note: "" }),
  ...TODO_STATUSES.map((status) =>
    valid("todos", `the status "${status}"`, { status }),
  ),
  invalid("todos", "an unknown status", { status: "cancelled" }),
  ...PRIORITIES.map((priority) =>
    valid("todos", `the priority "${priority}"`, { priority }),
  ),
  invalid("todos", "an unknown priority", { priority: "P3" }),
  invalid("todos", "no time of status", { statusAt: null }),
  valid("todos", "both days, the due one first", {
    plannedOn: "2027-01-05",
    dueOn: "2027-01-04",
  }),
  valid("todos", "a leap day", { dueOn: "2028-02-29" }),
  invalid("todos", "a day that does not exist", { dueOn: "2027-02-29" }),
  invalid("todos", "the year 0", { plannedOn: "0000-01-01" }),
];
