/**
 * Applies the mutations a device sends, in order, in one transaction, and
 * decides what a conflict becomes (docs/adr/0002-sync-conflicts.md). Nothing
 * the person wrote is overwritten or deleted by a device that did not know it:
 *
 *   1. edit against edit: the incoming version goes to a copy flagged "edit",
 *      the row in place is left alone;
 *   2. edit against delete and
 *   3. delete against edit: the row stays, with the modification, flagged
 *      "delete".
 *
 * The exception is the columns where the last gesture wins: the status of a
 * todo.
 */
import type { ClientBase } from "pg";

import { newId } from "@/lib/model/ids";
import { ROW_SCHEMAS, newRowDefaults } from "@/lib/model/schema";
import {
  TABLES,
  TABLE_NAMES,
  gestureTimeOf,
  togetherWith,
  type ColumnDef,
  type TableName,
} from "@/lib/model/tables";
import {
  pushedMutationSchema,
  type MutationResult,
  type PushResponse,
  type PushedMutation,
  type RowRef,
  type RowSet,
} from "@/lib/sync/protocol";

import {
  writesSince,
  findProcessed,
  recordMutation,
  recordWrite,
  unseenCopies,
  type Write,
} from "./journal";
import {
  UnreadableRowError,
  insertRow,
  lockRow,
  readCited,
  readRows,
  updateRow,
  type Db,
  type ServerRow,
  type Values,
} from "./rows";

/**
 * Advisory lock of the writers of synchronised rows, which the trigger
 * `set_sync_columns` takes too (0003_sync_journal.sql). A push takes it first,
 * before it reads anything.
 */
export const SYNC_LOCK = 7_305_111;

const NO_MENTION = { conflictOf: null, conflictKind: null, conflictAt: null };
/** What a modification may clear beside the business columns. */
const CLEARABLE = ["deletedAt", ...Object.keys(NO_MENTION)];
/** Cleared, but never set: a deletion is a mutation of its own. */
const isSettable = (name: string) => Object.hasOwn(NO_MENTION, name);

export interface PushInput {
  deviceId: string;
  /** Mutations as received: each one is validated on its own. */
  mutations: { id: string }[];
  /** Clock of the server; replaced in tests. */
  now?: Date;
}

/** A mutation the server refuses for good. */
class Rejection extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "Rejection";
  }
}

type Outcome = Pick<MutationResult, "conflict">;

/** One mutation being applied. */
interface Context {
  db: Db;
  deviceId: string;
  mutation: PushedMutation;
  /** Notes a row whose state goes back to the device. */
  touch: (rowId: string) => void;
}

const columnsOf = (table: TableName): Record<string, ColumnDef> =>
  TABLES[table].columns;

function pick(source: Values, names: Iterable<string>): Values {
  return Object.fromEntries([...names].map((name) => [name, source[name]]));
}

function filterValues(
  values: Values,
  keep: (name: string, value: unknown) => boolean,
): Values {
  return Object.fromEntries(
    Object.entries(values).filter(([name, value]) => keep(name, value)),
  );
}

const isEmpty = (values: Values) => Object.keys(values).length === 0;

/**
 * The mutation with the times it gives brought back to the clock of the
 * server: a device whose clock is ahead would win every "last gesture".
 */
function withClampedTimes(mutation: PushedMutation, now: Date): PushedMutation {
  const clamp = (time: string) =>
    Date.parse(time) > now.getTime() ? now.toISOString() : time;
  const columns = columnsOf(mutation.table);
  const fields = Object.fromEntries(
    Object.entries(mutation.fields).map(([name, value]) => [
      name,
      columns[name]?.type === "timestamp" && typeof value === "string"
        ? clamp(value)
        : value,
    ]),
  );
  return { ...mutation, fields, actedAt: clamp(mutation.actedAt) };
}

/**
 * A creation carries every business column. A modification carries whole
 * values: a status with its time, a place with its two columns. Only the
 * server deletes and makes conflicts: a modification may clear those marks, and
 * put back the mention it cleared (« Annuler » on a conflict sorted out).
 */
function checkFields({ table, type, fields }: PushedMutation): void {
  const business = Object.keys(columnsOf(table));
  const names = Object.keys(fields);
  const has = (name: string) => Object.hasOwn(fields, name);
  const isValid = {
    create: () =>
      business.every(has) && names.every((name) => business.includes(name)),
    update: () =>
      names.every((name) => {
        if (CLEARABLE.includes(name)) {
          return fields[name] === null || isSettable(name);
        }
        if (!business.includes(name)) return false;
        const time = gestureTimeOf(table, name);
        return (
          togetherWith(table, name).every(has) &&
          (time === undefined || has(time))
        );
      }),
    delete: () => names.length === 0,
  }[type]();
  if (!isValid) throw new Rejection("invalid_fields");
}

function validate(table: TableName, candidate: Values): Values {
  const { data, error } = ROW_SCHEMAS[table].safeParse(candidate);
  if (error) {
    throw new Rejection(`invalid_row:${error.issues[0]?.path.join(".") ?? ""}`);
  }
  return data;
}

async function insert(context: Context, candidate: Values): Promise<void> {
  const { db, deviceId, mutation } = context;
  const { table } = mutation;
  const row = validate(table, candidate);
  const rowId = row.id as string;
  const serverVersion = await insertRow(db, table, row);
  await recordWrite(db, deviceId, mutation, {
    rowId,
    serverVersion,
    fields: pick(row, Object.keys(columnsOf(table))),
  });
  context.touch(rowId);
}

async function change(
  context: Context,
  current: ServerRow,
  changes: Values,
): Promise<void> {
  if (isEmpty(changes)) return;
  const { db, deviceId, mutation } = context;
  const { table } = mutation;
  const row = validate(table, { ...current, ...changes });
  const fields = pick(row, Object.keys(changes));
  const serverVersion = await updateRow(db, table, current.id, fields);
  await recordWrite(db, deviceId, mutation, {
    rowId: current.id,
    serverVersion,
    fields,
  });
  context.touch(current.id);
}

/** The columns whose value differs from the one of the row. */
function differing(table: TableName, current: ServerRow, wanted: Values) {
  const columns = columnsOf(table);
  const instant = (value: unknown) =>
    typeof value === "string" ? Date.parse(value) : value;
  return filterValues(wanted, (name, value) =>
    columns[name]?.type === "timestamp"
      ? instant(value) !== instant(current[name])
      : value !== current[name],
  );
}

const isGesture = (table: TableName, name: string) =>
  gestureTimeOf(table, name) !== undefined;

/**
 * What the mutation changes among the columns where the last gesture wins.
 * A gesture made knowing the one in place always wins, even when the clock of
 * its device is behind: its time is then that of the gesture it replaces.
 */
function settleGestures(
  table: TableName,
  current: ServerRow,
  wanted: Values,
  writes: Write[],
): Values {
  const settled: Values = {};
  const times = new Set(
    Object.keys(wanted).map((name) => gestureTimeOf(table, name)!),
  );
  for (const time of times) {
    const gesture = filterValues(
      wanted,
      (name) => gestureTimeOf(table, name) === time,
    );
    const isOlder =
      Date.parse(gesture[time] as string) < Date.parse(current[time] as string);
    if (isOlder) {
      if (isContestedIn(writes, time)) continue;
      gesture[time] = current[time];
    }
    Object.assign(settled, differing(table, current, gesture));
  }
  return settled;
}

/**
 * Whether another device was the last to write a column, without this one
 * knowing. The writes of one device are never concurrent with one another: a
 * value it already replaced is settled.
 */
const isContestedIn = (writes: Write[], name: string) =>
  writes.findLast(({ fields }) => Object.hasOwn(fields, name))?.isOwn === false;

/** The deletion another device made without this one knowing, if any. */
const deletionAmong = (writes: Write[]) =>
  writes.findLast(({ isOwn, type }) => !isOwn && type === "delete");

/** The mention of a row kept against a deletion. */
function keptMention(current: ServerRow, deletedAt: string): Values {
  // A copy keeps the mention it has: it is still to be sorted.
  if (current.conflictKind === "edit") return {};
  return { conflictOf: null, conflictKind: "delete", conflictAt: deletedAt };
}

/**
 * Whether the mention of a row comes from a deletion this device made and now
 * takes back (« Annuler »): nobody wants the row deleted any more.
 */
function takesDeletionBack(
  current: ServerRow,
  wanted: Values,
  writes: Write[],
): boolean {
  const mention = writes.findLast(({ fields }) =>
    Object.hasOwn(fields, "conflictKind"),
  );
  return (
    wanted.deletedAt === null &&
    current.conflictKind === "delete" &&
    mention?.isOwn === true &&
    mention.type === "delete"
  );
}

/** The conflict to tell for it: none for a copy, which was told already. */
const keptConflict = (current: ServerRow): Outcome =>
  current.conflictKind === "edit"
    ? {}
    : { conflict: { kind: "delete", rowId: current.id } };

/**
 * Settles a modification on one row. `wanted`: the columns meant for this row.
 */
async function modify(
  context: Context,
  current: ServerRow,
  wanted: Values,
): Promise<Outcome> {
  const { db, deviceId, mutation } = context;
  const { table } = mutation;
  const writes = await writesSince(
    db,
    deviceId,
    current.id,
    mutation.baseVersion,
  );
  const gestures = settleGestures(
    table,
    current,
    filterValues(wanted, (name) => isGesture(table, name)),
    writes,
  );
  const edits = differing(
    table,
    current,
    filterValues(wanted, (name) => !isGesture(table, name)),
  );

  const deletion = deletionAmong(writes);
  if (current.deletedAt !== null && deletion !== undefined) {
    const changes = { ...gestures, ...edits };
    if (isEmpty(changes)) return {};
    await change(context, current, {
      ...changes,
      deletedAt: null,
      ...keptMention(current, deletion.actedAt),
    });
    return keptConflict(current);
  }

  const isWritten = (name: string) => isContestedIn(writes, name);
  // A mark set or cleared since is not the one this device saw.
  const clearings = filterValues(
    edits,
    (name) => CLEARABLE.includes(name) && !isWritten(name),
  );
  if (takesDeletionBack(current, wanted, writes)) {
    Object.assign(clearings, NO_MENTION);
  }
  const values = filterValues(edits, (name) => !CLEARABLE.includes(name));
  const isContested = Object.keys(values).some((name) =>
    togetherWith(table, name).some(isWritten),
  );
  if (!isContested) {
    await change(context, current, { ...gestures, ...clearings, ...values });
    return {};
  }
  // The status is the one of the todo, not of one of its versions.
  await change(context, current, gestures);
  const copyId = newId();
  await insert(context, {
    ...current,
    ...gestures,
    ...values,
    id: copyId,
    deletedAt: null,
    conflictOf: current.id,
    conflictKind: "edit",
    conflictAt: mutation.actedAt,
  });
  return { conflict: { kind: "edit", rowId: copyId } };
}

/**
 * A modification, sent to the versions of the row it is meant for. The device
 * may not know yet that copies of the row were made:
 *   - its own version was set aside: what it edits next, still seeing that
 *     version, continues the copy. One offline session makes one copy;
 *   - the status goes to the row and to the copies: a done todo is done in
 *     all its versions.
 */
async function applyUpdate(context: Context): Promise<Outcome> {
  const { db, deviceId, mutation } = context;
  const { table, rowId, fields } = mutation;
  const current = await lockRow(db, table, rowId);
  if (current === undefined) throw new Rejection("unknown_row");

  const copies = await unseenCopies(db, deviceId, rowId, mutation.knownVersion);
  const ownId = copies.findLast(({ isOwn }) => isOwn)?.id;
  const isEdit = (name: string) =>
    !isGesture(table, name) && !CLEARABLE.includes(name);
  const edits = filterValues(fields, isEdit);
  const others = filterValues(fields, (name) => !isEdit(name));
  const gestures = filterValues(fields, (name) => isGesture(table, name));

  // A row deleted since is not brought back for its status alone when the
  // version of this device lives on in its copy.
  const skipsRow = current.deletedAt !== null && ownId !== undefined;
  let outcome: Outcome = {};
  if (ownId === undefined) outcome = await modify(context, current, fields);
  else if (!skipsRow) await modify(context, current, others);

  for (const { id } of copies) {
    const copy = (await lockRow(db, table, id))!;
    const isOwn = id === ownId;
    // A copy sorted out since only comes back for what was typed in it.
    const wanted = isOwn ? { ...edits, ...gestures } : gestures;
    if (copy.deletedAt !== null && (!isOwn || isEmpty(edits))) continue;
    const settled = await modify(context, copy, wanted);
    if (isOwn) outcome = settled;
  }
  return outcome;
}

async function applyDeletion(context: Context): Promise<Outcome> {
  const { db, deviceId, mutation } = context;
  const { table, rowId, baseVersion, actedAt } = mutation;
  const current = await lockRow(db, table, rowId);
  if (current === undefined) throw new Rejection("unknown_row");
  // Deleted on both sides: the same wish.
  if (current.deletedAt !== null) return {};
  const writes = await writesSince(db, deviceId, rowId, baseVersion);
  if (writes.every(({ isOwn, type }) => isOwn || type === "delete")) {
    await change(context, current, { deletedAt: actedAt });
    return {};
  }
  await change(context, current, keptMention(current, actedAt));
  return keptConflict(current);
}

async function applyCreation(context: Context): Promise<Outcome> {
  const { db, mutation } = context;
  const { table, rowId, fields } = mutation;
  // Identifiers are drawn at random: this is no second creation of one thing.
  if ((await lockRow(db, table, rowId)) !== undefined) {
    throw new Rejection("row_exists");
  }
  await insert(context, { ...newRowDefaults(), ...fields, id: rowId });
  return {};
}

/**
 * Why Postgres or the schema refuses the data of a mutation; undefined for a
 * failure of the server, which fails the whole push.
 */
function dataErrorReason(error: unknown): string | undefined {
  if (error instanceof Rejection) return error.reason;
  if (error instanceof UnreadableRowError) {
    return `unreadable_row:${error.column}`;
  }
  const { code, constraint } = (error ?? {}) as Record<string, unknown>;
  // Classes 22 (invalid data) and 23 (integrity constraint).
  if (typeof code !== "string" || !/^2[23]/.test(code)) return undefined;
  return typeof constraint === "string"
    ? `constraint:${constraint}`
    : `data:${code}`;
}

/** Runs some work that is undone alone if its data is refused. */
async function inSavepoint<T>(
  db: Db,
  run: () => Promise<T>,
): Promise<{ value: T } | { reason: string }> {
  await db.query("savepoint mutation");
  try {
    const value = await run();
    // Foreign keys are deferred: checked while the mutation can still be
    // undone alone.
    await db.query("set constraints all immediate");
    await db.query("set constraints all deferred");
    await db.query("release savepoint mutation");
    return { value };
  } catch (error) {
    const reason = dataErrorReason(error);
    if (reason === undefined) throw error;
    await db.query("rollback to savepoint mutation");
    await db.query("release savepoint mutation");
    return { reason };
  }
}

async function processMutation(context: Context): Promise<MutationResult> {
  const { db, deviceId, mutation } = context;
  const { id, type } = mutation;
  const applied = await inSavepoint(db, async () => {
    checkFields(mutation);
    const { conflict } = await {
      create: applyCreation,
      update: applyUpdate,
      delete: applyDeletion,
    }[type](context);
    const result: MutationResult =
      conflict === undefined
        ? { id, status: "applied" }
        : { id, status: "conflict", conflict };
    await recordMutation(db, deviceId, mutation, result);
    return result;
  });
  if ("value" in applied) return applied.value;
  const result: MutationResult = { id, status: "rejected", ...applied };
  await recordMutation(db, deviceId, mutation, result);
  return result;
}

/**
 * Processes a push in the transaction the caller opened. If it fails, nothing
 * is kept, and the device sends the same mutations again.
 */
export async function processPush(
  db: Pick<ClientBase, "query">,
  { deviceId, mutations, now = new Date() }: PushInput,
): Promise<PushResponse> {
  await db.query("select pg_advisory_xact_lock($1)", [SYNC_LOCK]);

  const results: MutationResult[] = [];
  const aimed = new Map<string, RowRef>();
  const touched = new Map<TableName, Set<string>>();
  const touchIn = (table: TableName) => (rowId: string) => {
    touched.set(table, (touched.get(table) ?? new Set()).add(rowId));
  };

  for (const received of mutations) {
    const processed = await findProcessed(db, received.id);
    let entry = processed;
    if (entry === undefined) {
      const { data } = pushedMutationSchema.safeParse(received);
      if (data === undefined) {
        // Nothing to record: it would be refused the same way again.
        const reason = "invalid_mutation";
        results.push({ id: received.id, status: "rejected", reason });
        continue;
      }
      const { table, rowId } = data;
      const result = await processMutation({
        db,
        deviceId,
        mutation: withClampedTimes(data, now),
        touch: touchIn(table),
      });
      entry = { table, rowId, result };
    }
    const { table, rowId, result } = entry;
    results.push(result);
    aimed.set(rowId, { table, id: rowId });
    touchIn(table)(rowId);
    if (result.conflict) touchIn(table)(result.conflict.rowId);
  }

  const rows: Partial<Record<TableName, ServerRow[]>> = {};
  const add = (table: TableName, row: ServerRow) => {
    const list = (rows[table] ??= []);
    if (!list.some(({ id }) => id === row.id)) list.push(row);
    aimed.delete(row.id);
  };
  for (const table of TABLE_NAMES) {
    const current = await readRows(db, table, [...(touched.get(table) ?? [])]);
    for (const row of current) add(table, row);
    // Another device may have moved a todo to a project this one does not
    // have yet.
    for (const cited of await readCited(db, table, current)) {
      add(cited.table, cited.row);
    }
  }
  return { results, rows: rows as RowSet, missing: [...aimed.values()] };
}
