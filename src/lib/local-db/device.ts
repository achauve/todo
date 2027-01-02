/**
 * Whether the application opens on this device, and what empties it.
 *
 * The session is an HttpOnly cookie that the page cannot read: this state is
 * what the device knows of it, offline too. It lives in the `meta` table, so
 * that every write can check it in its own transaction (`refuseIfLocked`).
 * IndexedDB runs the transactions on a same table one after the other, in
 * every tab: a write either passes before the device locks, or finds it
 * locked. The lock keeps the application closed; it encrypts nothing.
 */
import { newId } from "@/lib/model/ids";
import { forgetMonitoring } from "@/lib/monitoring/identity";

import { clearCapture } from "./capture-store";
import type { LocalDb } from "./db";
import { clearTypedTexts } from "./typed-texts-store";

export type DeviceState =
  | { lock: "neverSignedIn" }
  /**
   * - "open": signed in, and not refused since. Offline or with the server
   *   down, the device stays open;
   * - "sessionRefused": the server refused the session. The data stays, out
   *   of sight, until the next sign-in.
   */
  | {
      lock: "open" | "sessionRefused";
      email: string;
      /** Tells this sign-in from the next one. */
      signInId: string;
    }
  /** Signed out, and emptied. */
  | {
      lock: "signedOut";
      /**
       * The server has not confirmed that the session is over: the cookie may
       * still open it, and the sign-in page asks again.
       */
      revocationPending: boolean;
      /** Disconnected from another device, not by the person on this one. */
      fromElsewhere: boolean;
    };

export type DeviceLock = DeviceState["lock"];

const DEVICE = "device";

/** What is typed and kept outside of the database. */
function clearTyped(): void {
  clearCapture();
  clearTypedTexts();
}

/** Never throws for what is stored: this module alone writes it. */
export async function readDeviceState(db: LocalDb): Promise<DeviceState> {
  const entry = await db.meta.get(DEVICE);
  return (entry?.value as DeviceState | undefined) ?? { lock: "neverSignedIn" };
}

const writeDeviceState = (db: LocalDb, value: DeviceState) =>
  db.meta.put({ key: DEVICE, value });

/** A write refused because the device is locked, or locked meanwhile. */
export class DeviceLockedError extends Error {
  constructor(readonly lock: Exclude<DeviceLock, "open">) {
    super(`This device is locked (${lock}): nothing is written`);
    this.name = "DeviceLockedError";
  }
}

/**
 * Throws `DeviceLockedError` unless the device is open. Every write of the
 * application calls it first, inside a transaction that covers `db.meta`.
 */
export async function refuseIfLocked(db: LocalDb): Promise<void> {
  const { lock } = await readDeviceState(db);
  if (lock !== "open") throw new DeviceLockedError(lock);
}

/** Signed in: the device opens. What a refused session left stays. */
export async function openDevice(db: LocalDb, email: string): Promise<void> {
  // A tab may have been typing while another one emptied the device.
  const { lock } = await readDeviceState(db);
  if (lock !== "sessionRefused" && lock !== "open") clearTyped();
  await writeDeviceState(db, { lock: "open", email, signInId: newId() });
}

/**
 * The person signs out: the device is emptied first, and the server told
 * afterwards (`confirmRevocation`), so that closing the page in between never
 * leaves the data behind.
 */
export async function signOutDevice(db: LocalDb): Promise<void> {
  await db.transaction("rw", db.tables, () => emptyDevice(db, false));
  void forgetMonitoring();
}

/** The server ended the session: nothing is left to ask it. */
export async function confirmRevocation(db: LocalDb): Promise<void> {
  await db.transaction("rw", db.meta, async () => {
    const state = await readDeviceState(db);
    if (state.lock === "signedOut") {
      await writeDeviceState(db, { ...state, revocationPending: false });
    }
  });
}

/**
 * Applies a refusal of the server (`401 unauthenticated`) to a request sent
 * during the sign-in `signInId`, read before sending it. With `wipe`, the
 * device was disconnected from another one: it empties itself. Without, it
 * locks and nothing is erased.
 *
 * False, and nothing touched, when the device is no longer open under that
 * sign-in: a late answer to the previous session must not lock the new one.
 */
export async function applyRefusal(
  db: LocalDb,
  signInId: string,
  { wipe }: { wipe: boolean },
): Promise<boolean> {
  const isApplied = await db.transaction("rw", db.tables, async () => {
    const state = await readDeviceState(db);
    if (state.lock !== "open" || state.signInId !== signInId) return false;
    if (wipe) await emptyDevice(db, true);
    else await writeDeviceState(db, { ...state, lock: "sessionRefused" });
    return true;
  });
  // Outside the transaction, like what Sentry kept: its failures stay its own.
  if (isApplied && wipe) void forgetMonitoring();
  return isApplied;
}

/**
 * Runs inside a transaction over every table. The database is emptied rather
 * than deleted: deleting waits for every other tab to close it, and a tab that
 * writes meanwhile would create it again, unlocked.
 */
async function emptyDevice(db: LocalDb, fromElsewhere: boolean): Promise<void> {
  for (const table of db.tables) await table.clear();
  clearTyped();
  await writeDeviceState(db, {
    lock: "signedOut",
    revocationPending: true,
    fromElsewhere,
  });
}
