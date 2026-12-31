/** What changed since a cursor: the rows whose version is above it. */
import { TABLE_NAMES, type TableName } from "@/lib/model/tables";
import {
  PULL_PAGE_SIZE,
  type PullResponse,
  type RowSet,
} from "@/lib/sync/protocol";

import { readCited, selectList, type Db, type ServerRow } from "./rows";

/**
 * Reads a page of changes, in a `repeatable read` transaction the caller
 * opened: a push that commits meanwhile is entirely above the new cursor.
 */
export async function readChanges(
  db: Db,
  cursor: number,
  pageSize = PULL_PAGE_SIZE,
): Promise<PullResponse> {
  const changed: { table: TableName; row: ServerRow }[] = [];
  for (const table of TABLE_NAMES) {
    // One more than a page per table is enough to know whether more waits.
    const { rows } = await db.query<ServerRow>(
      `select ${selectList(table)} from ${table}
       where server_version > $1 order by server_version limit $2`,
      [cursor, pageSize + 1],
    );
    for (const row of rows) changed.push({ table, row });
  }
  changed.sort((a, b) => a.row.serverVersion - b.row.serverVersion);

  const page = changed.slice(0, pageSize);
  const rows: Partial<Record<TableName, ServerRow[]>> = {};
  for (const { table, row } of page) (rows[table] ??= []).push(row);
  // A project changed after its todos comes in a later page: sent with them
  // too, or they would have no space until then. The device has the others.
  for (const table of TABLE_NAMES) {
    const cited = await readCited(db, table, rows[table] ?? [], cursor);
    for (const { table: target, row } of cited) {
      const list = (rows[target] ??= []);
      if (!list.some(({ id }) => id === row.id)) list.push(row);
    }
  }
  return {
    rows: rows as RowSet,
    cursor: page.at(-1)?.row.serverVersion ?? cursor,
    hasMore: changed.length > pageSize,
  };
}
