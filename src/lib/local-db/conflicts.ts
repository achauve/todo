/**
 * The conflicts to sort out, and the choices that end them
 * (docs/adr/0002-sync-conflicts.md). The server makes them; every choice is an
 * ordinary gesture, which the sync takes to the other devices.
 */
import { placeOf, type Place } from "@/lib/model/place";
import type { Project, Todo } from "@/lib/model/schema";
import { isSetAside } from "@/lib/model/set-aside";
import {
  TABLES,
  TABLE_NAMES,
  gestureTimeOf,
  type TableName,
} from "@/lib/model/tables";

import type { LocalDb } from "./db";
import { readProjects } from "./reads";
import { write, type Changes, type WriteOptions } from "./write";

/** One version of a todo or of a project, and where it is. */
export interface Version extends Place {
  row: Todo | Project;
}

export interface Conflict {
  table: TableName;
  /** The row the lists show; null once it was deleted. */
  inPlace: Version | null;
  /** The latest first; empty when a deletion met a modification. */
  setAside: Version[];
}

const rowsOf = (db: LocalDb, table: TableName) =>
  db.table<Todo | Project, string>(table);

const timeOf = ({ inPlace, setAside }: Conflict): string =>
  (setAside[0] ?? inPlace)?.row.conflictAt ?? "";

/** The latest conflict first. */
export function readConflicts(db: LocalDb): Promise<Conflict[]> {
  return db.transaction("r", db.todos, db.projects, async () => {
    const projects = await readProjects(db);
    const versionOf = (row: Todo | Project): Version =>
      "title" in row
        ? { row, ...placeOf(row, projects) }
        : { row, space: row.space, project: null };

    const conflicts: Conflict[] = [];
    for (const table of TABLE_NAMES) {
      const rows = rowsOf(db, table);
      const flagged = await rows
        .where("conflictKind")
        .anyOf("edit", "delete")
        .filter(({ deletedAt }) => deletedAt === null)
        .toArray();
      const byOriginal = new Map<string, (Todo | Project)[]>();
      for (const row of flagged) {
        // A version set aside may have been changed on two devices in turn: its
        // copies are versions of the same thing.
        let originalId = row.id;
        for (let next = row.conflictOf; next !== null;) {
          originalId = next;
          next = (await rows.get(next))?.conflictOf ?? null;
        }
        const copies = byOriginal.get(originalId) ?? [];
        if (isSetAside(row)) copies.push(row);
        byOriginal.set(originalId, copies);
      }
      for (const [id, copies] of byOriginal) {
        const original = await rows.get(id);
        conflicts.push({
          table,
          inPlace:
            original === undefined || original.deletedAt !== null
              ? null
              : versionOf(original),
          setAside: copies
            .sort((a, b) => (a.conflictAt! < b.conflictAt! ? 1 : -1))
            .map(versionOf),
        });
      }
    }
    return conflicts.sort((a, b) => (timeOf(a) < timeOf(b) ? 1 : -1));
  });
}

export const countConflicts = async (db: LocalDb): Promise<number> =>
  (await readConflicts(db)).length;

/** The version to keep, all of them as so many rows, or none. */
export type Choice = { keepId: string } | "all" | "none";

/** What a choice changed, row by row, with the values there were. */
export type Undoing = {
  table: TableName;
  id: string;
  before: Changes<TableName>;
}[];

const NO_MENTION = { conflictOf: null, conflictKind: null, conflictAt: null };

/** What a person writes in a row: not its status, which is never in conflict. */
const writtenColumns = (table: TableName) =>
  Object.keys(TABLES[table].columns).filter(
    (name) => gestureTimeOf(table, name) === undefined,
  );

/**
 * Ends a conflict. Returns what `undoChoice` needs. A version kept in place of
 * the original takes its row: a project keeps its todos.
 */
export function sortConflict(
  db: LocalDb,
  { table, inPlace, setAside }: Conflict,
  choice: Choice,
  options?: WriteOptions,
): Promise<Undoing> {
  return write(
    db,
    async (tx) => {
      const undoing: Undoing = [];
      const change = async (id: string, changes: Record<string, unknown>) => {
        const row = (await tx.get(table, id)) as unknown as Record<
          string,
          unknown
        >;
        const before = Object.fromEntries(
          Object.keys(changes).map((name) => [name, row[name]]),
        ) as Changes<TableName>;
        if (await tx.update(table, id, changes as Changes<TableName>)) {
          undoing.push({ table, id, before });
        }
      };
      const remove = async (id: string) => {
        if (await tx.remove(table, id)) {
          undoing.push({ table, id, before: { deletedAt: null } });
        }
      };

      const originalId = inPlace?.row.id;
      const copyIds = setAside.map(({ row }) => row.id);
      const ids = originalId === undefined ? copyIds : [originalId, ...copyIds];
      if (choice === "none") {
        for (const id of ids) await remove(id);
      } else if (choice === "all") {
        for (const id of ids) await change(id, NO_MENTION);
      } else {
        const { keepId } = choice;
        const targetId = originalId ?? keepId;
        const kept = (await tx.get(table, keepId)) as unknown as Record<
          string,
          unknown
        >;
        const values =
          keepId === targetId
            ? {}
            : Object.fromEntries(
                writtenColumns(table).map((name) => [name, kept[name]]),
              );
        await change(targetId, { ...values, ...NO_MENTION });
        for (const id of ids) if (id !== targetId) await remove(id);
      }
      return undoing;
    },
    options,
  );
}

/** « Annuler »: the conflict is there again. */
export function undoChoice(
  db: LocalDb,
  undoing: Undoing,
  options?: WriteOptions,
): Promise<void> {
  return write(
    db,
    async (tx) => {
      for (const { table, id, before } of undoing) {
        await tx.update(table, id, before);
      }
    },
    options,
  );
}
