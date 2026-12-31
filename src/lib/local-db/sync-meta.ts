/** What the device remembers of the synchronisation, in the `meta` store. */
import { newId } from "@/lib/model/ids";

import type { LocalDb } from "./db";

const CURSOR = "cursor";
const KNOWN_VERSION = "knownVersion";
const DEVICE_ID = "deviceId";

async function readVersion(db: LocalDb, key: string): Promise<number> {
  const entry = await db.meta.get(key);
  return typeof entry?.value === "number" ? entry.value : 0;
}

/** Moves a version forward. It never goes back. */
async function advance(
  db: LocalDb,
  key: string,
  version: number,
): Promise<void> {
  if (version > (await readVersion(db, key))) {
    await db.meta.put({ key, value: version });
  }
}

/** Where the next pull starts: everything up to there was received. */
export const readCursor = (db: LocalDb) => readVersion(db, CURSOR);

export const advanceCursor = (db: LocalDb, cursor: number) =>
  advance(db, CURSOR, cursor);

/**
 * Highest `serverVersion` received, by a pull or in the answer to a push.
 * Unlike the cursor, it does not say that everything below was received.
 */
export const readKnownVersion = (db: LocalDb) => readVersion(db, KNOWN_VERSION);

export const advanceKnownVersion = (db: LocalDb, version: number) =>
  advance(db, KNOWN_VERSION, version);

/**
 * Identifier of this device for the sync, created on first use: the server
 * tells its writes from those of the others. Call it in a transaction that
 * covers `meta`.
 */
export async function ensureDeviceId(db: LocalDb): Promise<string> {
  const entry = await db.meta.get(DEVICE_ID);
  if (typeof entry?.value === "string") return entry.value;
  const deviceId = newId();
  await db.meta.put({ key: DEVICE_ID, value: deviceId });
  return deviceId;
}
