/**
 * Queue of pending mutations: what was changed on this device and that the
 * server does not know yet. `write` (./write) fills it, in the transaction
 * that changes the rows; the sync engine sends it in order and empties it.
 */
import type { PushedMutation } from "@/lib/sync/protocol";

import type { LocalDb } from "./db";

export interface Mutation extends PushedMutation {
  /** Order in the queue, given by the local database. */
  seq: number;
  /** Everything one gesture wrote: a project and its first todo, say. */
  gestureId: string;
}

export const MUTATION_STORE = "++seq, &id, rowId";

/** How many gestures the server does not know yet. */
export async function countPendingGestures(
  db: Pick<LocalDb, "mutations">,
): Promise<number> {
  const pending = await db.mutations.toArray();
  return new Set(pending.map(({ gestureId }) => gestureId)).size;
}
