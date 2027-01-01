/**
 * Validation schemas and types of the synchronised rows, shared by the client
 * and the server. A row has the same property names everywhere but in
 * Postgres, which uses snake_case (`toSqlName` in ./tables).
 */
import { z } from "zod";

import { civilDateSchema } from "./civil-date";
import type { TableName } from "./tables";

export const SPACES = ["pro", "perso"] as const;
export const TODO_STATUSES = ["open", "waiting", "done"] as const;
/** The most pressing first. */
export const PRIORITIES = ["P0", "P1", "P2"] as const;
export const CONFLICT_KINDS = ["edit", "delete"] as const;

export const PROJECT_NAME_MAX_LENGTH = 120;
export const TITLE_MAX_LENGTH = 300;
export const NOTE_MAX_LENGTH = 10_000;

export const idSchema = z.uuid();

/** Instant, ISO 8601 with an offset. Its year has four digits in UTC. */
export const timestampSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => {
    const year = new Date(value).getUTCFullYear();
    return year >= 1 && year <= 9999;
  }, "The year must be between 1 and 9999");

/** Postgres stores no null character. */
const storable = (value: string) => !value.includes("\0");

/**
 * A text typed or pasted. One cut in the middle of an emoji ends with half a
 * character, which Postgres refuses in JSON: it becomes "\ufffd".
 */
const textSchema = () => z.string().overwrite((value) => value.toWellFormed());

/** One line typed by the person: trimmed, never empty. */
const lineSchema = (maxLength: number) =>
  textSchema().trim().min(1).max(maxLength).refine(storable);

/** Columns of every row, as a device sees them. */
const syncShape = {
  id: idSchema,
  /** Set by the server: null until the first synchronisation. */
  createdAt: timestampSchema.nullable(),
  updatedAt: timestampSchema.nullable(),
  serverVersion: z.number().int().positive().nullable(),
  /** Logical deletion: rows are never physically deleted. */
  deletedAt: timestampSchema.nullable(),
  /** For a conflict copy: the row it was copied from. */
  conflictOf: idSchema.nullable(),
  /**
   * "edit": a copy that keeps the version that arrived second.
   * "delete": a row changed on one device and deleted on another, kept.
   */
  conflictKind: z.enum(CONFLICT_KINDS).nullable(),
  /** When the version set aside, or the deletion, was made on its device. */
  conflictAt: timestampSchema.nullable(),
};

function checkConflictMarker(
  row: {
    conflictOf: string | null;
    conflictKind: (typeof CONFLICT_KINDS)[number] | null;
    conflictAt: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  if ((row.conflictOf !== null) !== (row.conflictKind === "edit")) {
    ctx.addIssue({
      code: "custom",
      path: ["conflictOf"],
      message: "Only a conflict copy has an original, and it must have one",
    });
  }
  if ((row.conflictAt !== null) !== (row.conflictKind !== null)) {
    ctx.addIssue({
      code: "custom",
      path: ["conflictAt"],
      message: "Only a conflict has a time, and it must have one",
    });
  }
}

export const projectSchema = z
  .object({
    ...syncShape,
    name: lineSchema(PROJECT_NAME_MAX_LENGTH),
    space: z.enum(SPACES),
    archived: z.boolean(),
  })
  .superRefine(checkConflictMarker);

export const todoSchema = z
  .object({
    ...syncShape,
    title: lineSchema(TITLE_MAX_LENGTH),
    /** Not trimmed. An empty note is null. */
    note: textSchema().min(1).max(NOTE_MAX_LENGTH).refine(storable).nullable(),
    /** Null in a project, which gives its own: read it with `placeOf`. */
    space: z.enum(SPACES).nullable(),
    projectId: idSchema.nullable(),
    /** « Prévu le ». */
    plannedOn: civilDateSchema.nullable(),
    /** « Échéance ». */
    dueOn: civilDateSchema.nullable(),
    /** Null for an ordinary todo. */
    priority: z.enum(PRIORITIES).nullable(),
    status: z.enum(TODO_STATUSES),
    /** When it took this status: for a done todo, when it was done. */
    statusAt: timestampSchema,
    notedAt: timestampSchema,
  })
  .superRefine((row, ctx) => {
    checkConflictMarker(row, ctx);
    if ((row.space === null) === (row.projectId === null)) {
      ctx.addIssue({
        code: "custom",
        path: ["space"],
        message: "A todo has either a project or a space of its own",
      });
    }
  });

/** Row schema of each synchronised table. */
export const ROW_SCHEMAS = {
  projects: projectSchema,
  todos: todoSchema,
} as const satisfies Record<TableName, z.ZodType>;

export type Space = (typeof SPACES)[number];
export type TodoStatus = (typeof TODO_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type ConflictKind = (typeof CONFLICT_KINDS)[number];
export type Project = z.infer<typeof projectSchema>;
export type Todo = z.infer<typeof todoSchema>;

/** Row type of each synchronised table. */
export type Rows = {
  [Table in TableName]: z.infer<(typeof ROW_SCHEMAS)[Table]>;
};

/** Columns of a row that say something of it, without the sync columns. */
export type Fields = {
  [Table in TableName]: Omit<Rows[Table], keyof typeof syncShape>;
};

/** Sync columns of a row created on this device and not synchronised yet. */
export function newRowDefaults(): Omit<
  { [Name in keyof typeof syncShape]: null },
  "id"
> {
  return {
    createdAt: null,
    updatedAt: null,
    serverVersion: null,
    deletedAt: null,
    conflictOf: null,
    conflictKind: null,
    conflictAt: null,
  };
}
