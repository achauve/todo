/**
 * Brings what the server answers into the local database. The local state is
 * always that of the server, with the pending mutations replayed on top.
 * Nothing here adds a mutation to the queue.
 */
import type { LocalDb } from "@/lib/local-db/db";
import { refuseIfLocked } from "@/lib/local-db/device";
import type { Mutation } from "@/lib/local-db/mutations";
import { advanceCursor, advanceKnownVersion } from "@/lib/local-db/sync-meta";
import { newRowDefaults, type Rows } from "@/lib/model/schema";
import { TABLE_NAMES, type TableName } from "@/lib/model/tables";

import type { PullResponse, PushResponse, RowRef, RowSet } from "./protocol";

type AnyRow = Rows[TableName] & Record<string, unknown>;

const rowsOf = (db: LocalDb, table: TableName) =>
  db.table<AnyRow, string>(table);

/** One transaction over everything a sync writes: all of it, or nothing. */
function inSyncTransaction<T>(db: LocalDb, run: () => Promise<T>): Promise<T> {
  const stores = [
    ...TABLE_NAMES.map((table) => db.table(table)),
    db.mutations,
    db.meta,
  ];
  return db.transaction("rw", stores, async () => {
    // Signed out while the request was on its way: the answer is dropped.
    await refuseIfLocked(db);
    return run();
  });
}

/** Applies a pending mutation again to the row it aims at. */
async function replay(db: LocalDb, mutation: Mutation): Promise<void> {
  const { table, rowId, type, fields, actedAt } = mutation;
  const row = await rowsOf(db, table).get(rowId);
  if (type === "create") {
    if (row !== undefined) return;
    const created = { ...newRowDefaults(), ...fields, id: rowId };
    await rowsOf(db, table).put(created as AnyRow);
    return;
  }
  // Nothing to show of a row nobody has: the server will reject the mutation.
  if (row === undefined) return;
  const changes = type === "delete" ? { deletedAt: actedAt } : fields;
  await rowsOf(db, table).put({ ...row, ...changes } as AnyRow);
}

/** Replaces local rows with those of the server, then replays the queue. */
async function storeServerRows(
  db: LocalDb,
  rows: RowSet,
  missing: RowRef[] = [],
): Promise<void> {
  const affected: string[] = [];
  let highest = 0;
  for (const table of TABLE_NAMES) {
    const received = (rows[table] ?? []) as AnyRow[];
    const local = await rowsOf(db, table).bulkGet(received.map(({ id }) => id));
    // An answer that comes late never brings back an older version.
    const current = received.filter(
      ({ serverVersion }, index) =>
        (serverVersion ?? 0) >= (local[index]?.serverVersion ?? 0),
    );
    await rowsOf(db, table).bulkPut(current);
    for (const { id, serverVersion } of current) {
      affected.push(id);
      highest = Math.max(highest, serverVersion ?? 0);
    }
  }
  for (const { table, id } of missing) {
    await rowsOf(db, table).delete(id);
    affected.push(id);
  }
  await advanceKnownVersion(db, highest);
  const pending = await db.mutations.where("rowId").anyOf(affected).toArray();
  pending.sort((a, b) => a.seq - b.seq);
  for (const mutation of pending) await replay(db, mutation);
}

/**
 * Takes the answer to a push: what the server processed leaves the queue, and
 * the rows take their state on the server. Returns how many left the queue.
 */
export function applyPushResponse(
  db: LocalDb,
  response: PushResponse,
): Promise<number> {
  return inSyncTransaction(db, async () => {
    const processed = await db.mutations
      .where("id")
      .anyOf(response.results.map(({ id }) => id))
      .delete();
    await storeServerRows(db, response.rows, response.missing);
    return processed;
  });
}

/** Takes a page of changes, and moves the cursor to its end. */
export function applyPullResponse(
  db: LocalDb,
  response: PullResponse,
): Promise<void> {
  return inSyncTransaction(db, async () => {
    await storeServerRows(db, response.rows);
    await advanceCursor(db, response.cursor);
  });
}
