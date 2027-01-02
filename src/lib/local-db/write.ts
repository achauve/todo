/**
 * The only way to write a synchronised row on the device. Screens use the
 * gestures of ./gestures, or `write` for one that is not there.
 *
 * `write` opens one transaction over the rows and the queue: every row it
 * writes adds its mutation in that same transaction. Both are stored or
 * neither is, offline or not.
 */
import { newId } from "@/lib/model/ids";
import {
  ROW_SCHEMAS,
  newRowDefaults,
  type Fields,
  type Rows,
  type Todo,
} from "@/lib/model/schema";
import {
  TABLES,
  TABLE_NAMES,
  gestureTimeOf,
  togetherWith,
  type ColumnDef,
  type TableName,
} from "@/lib/model/tables";
import { noteGesture } from "@/lib/monitoring/identity";
import type { PushedMutation } from "@/lib/sync/protocol";

import type { LocalDb } from "./db";
import { refuseIfLocked } from "./device";
import { readKnownVersion } from "./sync-meta";
import { noteWritten } from "./typed-texts-store";

/** The time of the gesture is set by `write`. */
type WithoutTimes<Row> = Omit<Row, "statusAt">;

export type NewRow<Table extends TableName> = WithoutTimes<Fields[Table]>;

/**
 * What a write may change: the business columns, the deletion, which it clears
 * (« Annuler »), and the mention of a conflict: cleared once sorted out, put
 * back when that is undone. Only the server makes a conflict.
 */
export type Changes<Table extends TableName> = Partial<
  WithoutTimes<Fields[Table]> &
    Pick<Todo, "conflictOf" | "conflictKind" | "conflictAt"> & {
      deletedAt: null;
    }
>;

export class RowNotFoundError extends Error {
  constructor(
    readonly table: TableName,
    readonly rowId: string,
  ) {
    super(`No row ${rowId} in ${table}`);
    this.name = "RowNotFoundError";
  }
}

/** What the person saw when they started, when the row may have changed since. */
export type Seen = Partial<
  Pick<PushedMutation, "baseVersion" | "knownVersion">
>;

export interface WriteContext {
  /** Time of the gesture, on the clock of the device. */
  readonly now: string;
  /** Reads a row, deleted or not. */
  get<Table extends TableName>(
    table: Table,
    id: string,
  ): Promise<Rows[Table] | undefined>;
  /** Creates a row and returns its identifier, a new one unless given. */
  create<Table extends TableName>(
    table: Table,
    row: NewRow<Table>,
    id?: string,
  ): Promise<string>;
  /**
   * Changes a row. An undefined value is left out. Only what really changes is written and sent; returns
   * false when nothing does.
   */
  update<Table extends TableName>(
    table: Table,
    id: string,
    changes: Changes<Table>,
    seen?: Seen,
  ): Promise<boolean>;
  /** Logical deletion. Returns false when the row is deleted already. */
  remove(table: TableName, id: string): Promise<boolean>;
}

export interface WriteOptions {
  /** Clock of the device; replaced in tests. */
  now?: Date;
}

type AnyRow = Rows[TableName] & Record<string, unknown>;

/**
 * Runs a gesture. It only awaits what the context gives: waiting for anything
 * else (a request, a timer) would end the transaction of IndexedDB.
 *
 * Fails with a `ZodError` on an invalid value, and with `DeviceLockedError`
 * once the device is locked; nothing is written then.
 */
export function write<Result>(
  db: LocalDb,
  gesture: (context: WriteContext) => Promise<Result>,
  options: WriteOptions = {},
): Promise<Result> {
  const now = (options.now ?? new Date()).toISOString();
  const gestureId = newId();
  const startedAt = Date.now();
  const written = new Set<string>();
  const rows = (table: TableName) => db.table<AnyRow, string>(table);

  const existing = async (table: TableName, id: string) => {
    const row = await rows(table).get(id);
    if (row === undefined) throw new RowNotFoundError(table, id);
    return row;
  };

  /** A todo is never put in a project this device does not have. */
  const checkReferences = async (table: TableName, values: object) => {
    const columns: Record<string, ColumnDef> = TABLES[table].columns;
    for (const [name, value] of Object.entries(values)) {
      const target = columns[name]?.references;
      if (target !== undefined && typeof value === "string") {
        await existing(target as TableName, value);
      }
    }
  };

  const enqueue = async (
    mutation: Pick<PushedMutation, "table" | "type" | "fields">,
    before: AnyRow,
    seen: Seen = {},
  ) => {
    written.add(`${mutation.type} ${mutation.table}`);
    // A change that still waits hides the value of the server: this gesture,
    // made on what the screen shows, knows no more than that change did.
    const pending = await db.mutations
      .where("rowId")
      .equals(before.id)
      .filter(
        ({ fields }) =>
          mutation.type === "delete" ||
          Object.keys(mutation.fields).some((name) =>
            Object.hasOwn(fields, name),
          ),
      )
      .toArray();
    const lowest = (own: number, name: "baseVersion" | "knownVersion") =>
      Math.min(
        own,
        seen[name] ?? Infinity,
        ...pending.map((waiting) => waiting[name]),
      );
    await db.mutations.add({
      ...mutation,
      id: newId(),
      gestureId,
      rowId: before.id,
      baseVersion: lowest(before.serverVersion ?? 0, "baseVersion"),
      knownVersion: lowest(await readKnownVersion(db), "knownVersion"),
      actedAt: now,
    });
  };

  const context: WriteContext = {
    now,
    get: <Table extends TableName>(table: Table, id: string) =>
      db.table<Rows[Table], string>(table).get(id),

    async create(table, values, id = newId()) {
      const wanted: Record<string, unknown> = { ...values };
      for (const name of Object.keys(TABLES[table].columns)) {
        if (gestureTimeOf(table, name) === name) wanted[name] = now;
      }
      await checkReferences(table, wanted);
      const row = ROW_SCHEMAS[table].parse({
        ...newRowDefaults(),
        ...wanted,
        id,
      }) as AnyRow;
      await rows(table).add(row);
      // The validated values, not the ones received: titles are trimmed.
      const fields = Object.fromEntries(
        Object.keys(TABLES[table].columns).map((name) => [name, row[name]]),
      );
      await enqueue({ table, type: "create", fields }, row);
      return row.id;
    },

    async update(table, id, received, seen) {
      const changes = Object.fromEntries(
        Object.entries(received).filter(([, value]) => value !== undefined),
      );
      const before = await existing(table, id);
      const after = ROW_SCHEMAS[table].parse({
        ...before,
        ...changes,
      }) as AnyRow;
      const changed = new Set(
        Object.keys(changes).filter((name) => after[name] !== before[name]),
      );
      if (changed.size === 0) return false;
      await checkReferences(table, changes);
      for (const name of [...changed]) {
        const time = gestureTimeOf(table, name);
        if (time !== undefined) {
          after[time] = now;
          changed.add(time);
        }
        // Half of a value held in two columns never goes alone.
        for (const other of togetherWith(table, name)) changed.add(other);
      }
      await rows(table).put(after);
      const fields = Object.fromEntries(
        [...changed].map((name) => [name, after[name]]),
      );
      await enqueue({ table, type: "update", fields }, before, seen);
      if (table === "todos") await noteWritten(db, id, fields, now);
      return true;
    },

    async remove(table, id) {
      const before = await existing(table, id);
      if (before.deletedAt !== null) return false;
      await rows(table).put({ ...before, deletedAt: now });
      await enqueue({ table, type: "delete", fields: {} }, before);
      return true;
    },
  };

  const done = db.transaction(
    "rw",
    [...TABLE_NAMES.map((table) => db.table(table)), db.mutations, db.meta],
    // Dexie keeps the transaction alive across `await` only in an async
    // function: do not make it a plain arrow.
    async () => {
      await refuseIfLocked(db);
      return gesture(context);
    },
  );
  return done.then((result) => {
    if (written.size > 0) noteGesture([...written].join(", "), startedAt);
    return result;
  });
}
