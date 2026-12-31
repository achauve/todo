/**
 * Reads and writes of the synchronised tables in Postgres, driven by the
 * catalogue. Rows come out with the names and the formats of the shared model
 * (camelCase, ISO strings), ready to be sent to a device.
 */
import type { ClientBase } from "pg";

import { ROW_SCHEMAS } from "@/lib/model/schema";
import {
  SERVER_ONLY_COLUMNS,
  TABLES,
  allColumns,
  toSqlName,
  type ColumnDef,
  type TableName,
} from "@/lib/model/tables";

/** A connection inside the transaction of a sync request. */
export type Db = Pick<ClientBase, "query">;

export type Values = Record<string, unknown>;

export type ServerRow = Values & {
  id: string;
  serverVersion: number;
  deletedAt: string | null;
  conflictOf: string | null;
  conflictKind: "edit" | "delete" | null;
};

/** ISO 8601 in UTC, as `Date.toISOString` writes it. */
export const isoInstant = (sql: string) =>
  `to_char(${sql} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

function selectExpression(name: string, column: ColumnDef): string {
  const sql = toSqlName(name);
  switch (column.type) {
    case "timestamp":
      return `${isoInstant(sql)} as "${name}"`;
    case "date":
      return `to_char(${sql}, 'YYYY-MM-DD') as "${name}"`;
    case "bigint":
      // Versions stay far below 2^53: a JavaScript number holds them exactly.
      return `${sql}::float8 as "${name}"`;
    default:
      return `${sql} as "${name}"`;
  }
}

/** Select list of a table. Names come from the catalogue, never from data. */
export function selectList(table: TableName): string {
  return Object.entries(allColumns(table))
    .map(([name, column]) => selectExpression(name, column))
    .join(", ");
}

/** Reads a row and locks it until the end of the transaction. */
export async function lockRow(
  db: Db,
  table: TableName,
  id: string,
): Promise<ServerRow | undefined> {
  const { rows } = await db.query<ServerRow>(
    `select ${selectList(table)} from ${table} where id = $1 for update`,
    [id],
  );
  return rows[0];
}

export async function readRows(
  db: Db,
  table: TableName,
  ids: readonly string[],
): Promise<ServerRow[]> {
  if (ids.length === 0) return [];
  const { rows } = await db.query<ServerRow>(
    `select ${selectList(table)} from ${table}
     where id = any($1::uuid[]) order by server_version`,
    [ids],
  );
  return rows;
}

/**
 * The rows that these ones cite and that are not among them (the project of a
 * todo). `above`: only those changed after this version.
 */
export async function readCited(
  db: Db,
  table: TableName,
  rows: readonly ServerRow[],
  above = 0,
): Promise<{ table: TableName; row: ServerRow }[]> {
  const found: { table: TableName; row: ServerRow }[] = [];
  const columns: Record<string, ColumnDef> = TABLES[table].columns;
  for (const [name, { references }] of Object.entries(columns)) {
    if (references === undefined) continue;
    const ids = new Set(
      rows.map((row) => row[name]).filter((id) => id !== null),
    );
    const target = references as TableName;
    for (const row of await readRows(db, target, [...ids] as string[])) {
      if (row.serverVersion > above) found.push({ table: target, row });
    }
  }
  return found;
}

/** Columns a push may write: everything the server does not set by itself. */
function writableColumns(table: TableName): string[] {
  return Object.keys(allColumns(table)).filter(
    (column) => !SERVER_ONLY_COLUMNS.includes(column),
  );
}

/** A write that would leave a row no device could read. */
export class UnreadableRowError extends Error {
  constructor(readonly column: string) {
    super(`The row written cannot be read again: ${column}`);
    this.name = "UnreadableRowError";
  }
}

/** The version of a row just written, as Postgres holds it. */
function writtenVersion(table: TableName, row: ServerRow | undefined): number {
  const { error } = ROW_SCHEMAS[table].safeParse(row);
  if (error) {
    throw new UnreadableRowError(String(error.issues[0]?.path[0] ?? ""));
  }
  return row!.serverVersion;
}

/** Inserts a row and returns the version it received. */
export async function insertRow(
  db: Db,
  table: TableName,
  row: Values,
): Promise<number> {
  const columns = writableColumns(table);
  const { rows } = await db.query<ServerRow>(
    `insert into ${table} (${columns.map(toSqlName).join(", ")})
     values (${columns.map((_, index) => `$${index + 1}`).join(", ")})
     returning ${selectList(table)}`,
    columns.map((column) => row[column]),
  );
  return writtenVersion(table, rows[0]);
}

/** Changes columns of a row and returns its new version. */
export async function updateRow(
  db: Db,
  table: TableName,
  id: string,
  changes: Values,
): Promise<number> {
  const writable = writableColumns(table);
  const columns = Object.keys(changes);
  for (const column of columns) {
    if (column === "id" || !writable.includes(column)) {
      throw new Error(`Column ${column} of ${table} cannot be written`);
    }
  }
  const { rows } = await db.query<ServerRow>(
    `update ${table}
     set ${columns.map((column, index) => `${toSqlName(column)} = $${index + 2}`).join(", ")}
     where id = $1
     returning ${selectList(table)}`,
    [id, ...columns.map((column) => changes[column])],
  );
  return writtenVersion(table, rows[0]);
}
