/**
 * Local database of the device (IndexedDB through Dexie). The screens read
 * and write here only, never in Postgres.
 *
 * Browser only: import it from client components.
 */
import Dexie, { type EntityTable } from "dexie";

import type { Rows } from "@/lib/model/schema";
import { dexieStores, type TableName } from "@/lib/model/tables";

import { MUTATION_STORE, type Mutation } from "./mutations";

export const LOCAL_DB_NAME = "todo";

/**
 * What the device remembers for itself, one entry per subject: never synced,
 * and erased with everything else when the device is emptied (./device).
 */
export interface MetaEntry {
  key: string;
  value: unknown;
}

export type LocalDb = Dexie & {
  [Table in TableName]: EntityTable<Rows[Table], "id">;
} & {
  mutations: EntityTable<Mutation, "seq">;
  meta: EntityTable<MetaEntry, "key">;
};

let instance: LocalDb | undefined;

/** The local database of the application, created on first use. */
export function getLocalDb(): LocalDb {
  instance ??= createLocalDb();
  return instance;
}

export function createLocalDb(name = LOCAL_DB_NAME): LocalDb {
  const db = new Dexie(name) as LocalDb;
  // Once the application is in use, a new table or index needs a new version:
  // changing this one would leave the existing databases without it.
  db.version(1).stores({
    ...dexieStores(),
    mutations: MUTATION_STORE,
    meta: "key",
  });
  return db;
}
