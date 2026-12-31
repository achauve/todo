/**
 * The journal of the sync (`sync_mutations`, `sync_writes`): what makes a push
 * idempotent, and what the detection of conflicts reads.
 */
import type { ConflictKind } from "@/lib/model/schema";
import type { TableName } from "@/lib/model/tables";
import type { MutationResult, PushedMutation } from "@/lib/sync/protocol";

import { isoInstant, type Db, type Values } from "./rows";

/** A mutation already processed: the row it aimed at and the answer given. */
export interface Processed {
  table: TableName;
  rowId: string;
  result: MutationResult;
}

export async function findProcessed(
  db: Db,
  mutationId: string,
): Promise<Processed | undefined> {
  const { rows } = await db.query<{
    table: TableName;
    rowId: string;
    outcome: MutationResult["status"];
    conflictKind: ConflictKind | null;
    conflictRowId: string | null;
    reason: string | null;
  }>(
    `select table_name as "table", row_id as "rowId", outcome,
            conflict_kind as "conflictKind",
            conflict_row_id as "conflictRowId", reason
     from sync_mutations where id = $1`,
    [mutationId],
  );
  const [entry] = rows;
  if (entry === undefined) return undefined;
  const { table, rowId, outcome, conflictKind, conflictRowId, reason } = entry;
  return {
    table,
    rowId,
    result: {
      id: mutationId,
      status: outcome,
      ...(conflictKind !== null &&
        conflictRowId !== null && {
          conflict: { kind: conflictKind, rowId: conflictRowId },
        }),
      ...(reason !== null && { reason }),
    },
  };
}

export async function recordMutation(
  db: Db,
  deviceId: string,
  mutation: PushedMutation,
  result: MutationResult,
): Promise<void> {
  await db.query(
    `insert into sync_mutations (
       id, device_id, table_name, row_id, type, outcome, conflict_kind,
       conflict_row_id, reason, acted_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      mutation.id,
      deviceId,
      mutation.table,
      mutation.rowId,
      mutation.type,
      result.status,
      result.conflict?.kind ?? null,
      result.conflict?.rowId ?? null,
      result.reason ?? null,
      mutation.actedAt,
    ],
  );
}

/** Notes a row written by a mutation, with the columns really changed. */
export async function recordWrite(
  db: Db,
  deviceId: string,
  mutation: PushedMutation,
  write: { rowId: string; serverVersion: number; fields: Values },
): Promise<void> {
  await db.query(
    `insert into sync_writes (
       server_version, mutation_id, device_id, row_id, type, fields, acted_at
     ) values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      write.serverVersion,
      mutation.id,
      deviceId,
      write.rowId,
      mutation.type,
      JSON.stringify(write.fields),
      mutation.actedAt,
    ],
  );
}

export interface Write {
  /** Written by the device whose mutation is being settled. */
  isOwn: boolean;
  type: PushedMutation["type"];
  fields: Values;
  actedAt: string;
}

/** What was written in a row above the version a device knew, in order. */
export async function writesSince(
  db: Db,
  deviceId: string,
  rowId: string,
  baseVersion: number,
): Promise<Write[]> {
  const { rows } = await db.query<Write>(
    `select device_id = $3 as "isOwn", type, fields, ${isoInstant("acted_at")} as "actedAt"
     from sync_writes
     where row_id = $1 and server_version > $2
     order by server_version`,
    [rowId, baseVersion, deviceId],
  );
  return rows;
}

/**
 * The copies of a row made above the version a device had received, oldest
 * first: it did not know them when it made its gesture. `isOwn`: the copy
 * keeps a version of this very device.
 */
export async function unseenCopies(
  db: Db,
  deviceId: string,
  rowId: string,
  knownVersion: number,
): Promise<{ id: string; isOwn: boolean }[]> {
  const { rows } = await db.query<{ id: string; isOwn: boolean }>(
    `select mutation.conflict_row_id as id,
            mutation.device_id = $2 as "isOwn"
     from sync_mutations mutation
     join sync_writes birth on birth.mutation_id = mutation.id
       and birth.row_id = mutation.conflict_row_id
     where mutation.row_id = $1 and mutation.conflict_kind = 'edit'
       and birth.server_version > $3
     order by birth.server_version`,
    [rowId, deviceId, knownVersion],
  );
  return rows;
}
