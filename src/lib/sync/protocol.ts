/**
 * What `push` and `pull` carry between a device and the server. Shared by the
 * routes and by the sync engine.
 */
import { z } from "zod";

import {
  CONFLICT_KINDS,
  ROW_SCHEMAS,
  idSchema,
  timestampSchema,
  type Rows,
} from "@/lib/model/schema";
import { TABLE_NAMES, type TableName } from "@/lib/model/tables";

/**
 * Version of the protocol and of the rows it carries. Raise it with every
 * change of either. 2: an update may put a conflict mention back. 3: a todo
 * has a priority.
 */
export const SYNC_SCHEMA_VERSION = 3;
/**
 * Oldest version the server still answers. Raise it when a device that runs
 * the previous code could not read the rows any more (a new column, a new
 * value in a closed list) or would lose something: it is told to update, and
 * keeps its queue. 3: the previous code would drop the priorities it reads, and
 * never ask for them again.
 */
export const MIN_CLIENT_SCHEMA_VERSION = 3;

export const SYNC_PATHS = {
  push: "/api/sync/push",
  pull: "/api/sync/pull",
} as const;

/** Mutations sent in one request. A longer queue is sent in several. */
export const PUSH_BATCH_SIZE = 200;
/** Rows returned by one pull. The device asks again while there are more. */
export const PULL_PAGE_SIZE = 500;

export const MUTATION_TYPES = ["create", "update", "delete"] as const;

const tableSchema = z.enum(TABLE_NAMES as [TableName, ...TableName[]]);
const versionSchema = z.number().int().min(0);

/** A mutation as a device sends it. */
export const pushedMutationSchema = z.object({
  /** The server ignores a mutation it has already seen. */
  id: idSchema,
  table: tableSchema,
  rowId: idSchema,
  type: z.enum(MUTATION_TYPES),
  /**
   * Wanted values, by name of property.
   * - "create": every business column of the row.
   * - "update": the changed columns only. `deletedAt: null` brings a deleted
   *   row back, the three `conflict*` at null remove a mention. Their former
   *   values put it back.
   * - "delete": empty.
   */
  fields: z.record(z.string(), z.unknown()),
  /** `serverVersion` of the row when the gesture was made; 0 if it had none. */
  baseVersion: versionSchema,
  /**
   * Highest `serverVersion` the device had received by then, all rows
   * together: tells whether it had seen the copy made of its own version.
   */
  knownVersion: versionSchema,
  /** When the gesture was made, on the clock of the device. */
  actedAt: timestampSchema,
});

export type PushedMutation = z.infer<typeof pushedMutationSchema>;

export const pushRequestSchema = z.object({
  schemaVersion: versionSchema,
  deviceId: idSchema,
  // Each mutation is validated on its own: an invalid one is rejected
  // without blocking the others.
  mutations: z.array(z.looseObject({ id: idSchema })).max(PUSH_BATCH_SIZE),
});

export const pullRequestSchema = z.object({
  schemaVersion: versionSchema,
  /** Where the previous pull ended; 0 the first time. */
  cursor: versionSchema,
});

/** Rows by table; a table without rows may be left out. */
export type RowSet = { [Table in TableName]?: Rows[Table][] };

export const countRows = (rows: RowSet): number =>
  TABLE_NAMES.reduce((total, table) => total + (rows[table]?.length ?? 0), 0);

const rowsSchema = z.object(
  Object.fromEntries(
    TABLE_NAMES.map((table) => [table, z.array(ROW_SCHEMAS[table]).optional()]),
  ),
) as unknown as z.ZodType<RowSet>;

const rowRefSchema = z.object({ table: tableSchema, id: idSchema });

export type RowRef = z.infer<typeof rowRefSchema>;

const mutationResultSchema = z.object({
  id: idSchema,
  /**
   * - "applied": written, or nothing to write.
   * - "conflict": nothing was lost, but a row now carries a conflict mention.
   * - "rejected": refused for good; the device takes the row of the server.
   * In the three cases, the mutation leaves the queue.
   */
  status: z.enum(["applied", "conflict", "rejected"]),
  /** The row that carries the mention. */
  conflict: z
    .object({ kind: z.enum(CONFLICT_KINDS), rowId: idSchema })
    .optional(),
  reason: z.string().optional(),
});

export type MutationResult = z.infer<typeof mutationResultSchema>;

export const pushResponseSchema = z.object({
  /** One result per mutation received, in the same order. */
  results: z.array(mutationResultSchema),
  /**
   * Current state of every row the mutations aimed at or wrote, with the
   * projects of its todos.
   */
  rows: rowsSchema,
  /** Rows aimed at that the server does not have. */
  missing: z.array(rowRefSchema),
});

export type PushResponse = z.infer<typeof pushResponseSchema>;

export const pullResponseSchema = z.object({
  /**
   * Rows above the cursor, deleted ones included. A todo never comes before
   * its project: without it, the device could not tell its space.
   */
  rows: rowsSchema,
  /** Cursor to send next time. */
  cursor: versionSchema,
  /** True when more rows are waiting above the new cursor. */
  hasMore: z.boolean(),
});

export type PullResponse = z.infer<typeof pullResponseSchema>;

/** Error codes of the sync routes, beside those of the session (`AUTH_ERRORS`). */
export const SYNC_ERRORS = {
  invalidRequest: "invalid_request",
  tooLarge: "too_large",
  clientTooOld: "client_too_old",
  /** Passing: the device keeps its queue until the server is up to date. */
  serverTooOld: "server_too_old",
  unavailable: "unavailable",
} as const;
