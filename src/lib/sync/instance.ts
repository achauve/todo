import { getLocalDb } from "@/lib/local-db/db";

import { createSyncEngine, type SyncEngine } from "./engine";

let instance: SyncEngine | undefined;

/** The sync of the application, on its local database (browser only). */
export function getSyncEngine(): SyncEngine {
  instance ??= createSyncEngine({ db: getLocalDb() });
  return instance;
}

/** Longer than a sync on a slow network; nobody waits more to sign out. */
const LAST_SYNC_TIMEOUT_MS = 10_000;

/**
 * Sends what still waits before the device is emptied. Ends without it when
 * there is no network, or when the server takes too long.
 */
export async function sendPendingChanges(): Promise<void> {
  await Promise.race([
    getSyncEngine().sync(),
    new Promise((resolve) => setTimeout(resolve, LAST_SYNC_TIMEOUT_MS)),
  ]);
}
