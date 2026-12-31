/**
 * Local database of the device (IndexedDB through Dexie). The screens read
 * and write here only, never in Postgres.
 *
 * Browser only: import it from client components.
 */
import Dexie, { type EntityTable } from "dexie";

import type { Rows } from "@/lib/model/schema";
import { dexieStores, type TableName } from "@/lib/model/tables";

export const LOCAL_DB_NAME = "todo";

export type LocalDb = Dexie & {
  [Table in TableName]: EntityTable<Rows[Table], "id">;
};

export function createLocalDb(name = LOCAL_DB_NAME): LocalDb {
  const db = new Dexie(name) as LocalDb;
  // Once the application is in use, a new table or index needs a new version:
  // changing this one would leave the existing databases without it.
  db.version(1).stores(dexieStores());
  return db;
}
