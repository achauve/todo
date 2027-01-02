"use client";

/**
 * The title and the note being typed in the detail, until the local database
 * holds them.
 *
 * They are written there a moment after the last key, and IndexedDB answers
 * later still: a page closed or loaded again meanwhile would lose them. As for
 * quick capture (./capture-store), `localStorage` comes first, at each key, and
 * what a closed page left is written when the application opens again. It is
 * erased with the database (./device).
 *
 * A text never replaces a version that the person did not see
 * (docs/adr/0002-sync-conflicts.md):
 *   - written on another device since: the text is sent with the version that
 *     was on the screen when the typing started, and the server sets it aside as
 *     a conflict, one for the whole typing;
 *   - written on this device since, in another tab: the last gesture stays;
 *   - todo deleted since: it stays deleted.
 */
import type { LocalDb } from "./db";
import { noteColumn } from "./gestures";
import { readKnownVersion } from "./sync-meta";
import {
  TAB,
  forgetTypedText,
  isStillKept,
  forgetWritten,
  isWrittenSince,
  readTypedTexts,
  startOfTyping,
  typedTextOf,
  type TextField,
  type TypedText,
} from "./typed-texts-store";
import { write } from "./write";

/** Held by a tab as long as it is open: its texts are its own. */
const lockOf = (tab: string) => `todo:typing:${tab}`;
const browserLocks = (): LockManager | undefined => navigator.locks;

let isHeld = false;

/** To call before anything is typed. */
export function holdTypedTexts(): void {
  const locks = browserLocks();
  if (isHeld || locks === undefined) return;
  isHeld = true;
  locks.request(lockOf(TAB), () => new Promise(() => {})).catch(() => {});
}

/**
 * Writes what was typed in this tab, and gives what is stored then. The text is
 * kept when the database fails.
 */
export const saveTypedText = (
  db: LocalDb,
  todoId: string,
  field: TextField,
  text: string,
): Promise<string | null> => {
  const now = new Date();
  const kept = typedTextOf(todoId, field);
  return writeTyped(
    db,
    kept?.text === text
      ? kept
      : // Refused by `localStorage`.
        { todoId, field, text, at: now.toISOString(), tab: TAB },
    { now, start: startOfTyping(todoId, field) },
  );
};

/** The tabs whose texts wait for them to be closed. */
const awaited = new Set<string>();

/**
 * Writes what could not be: the texts of this tab at once, those of another
 * one as soon as it is closed.
 */
export async function writeTypedTexts(db: LocalDb): Promise<void> {
  const tabs = new Set(readTypedTexts().map(({ tab }) => tab));
  await Promise.all([...tabs].map((tab) => writeTab(db, tab)));
}

async function writeTab(db: LocalDb, tab: string): Promise<void> {
  const writeAll = async () => {
    for (const typed of readTypedTexts()) {
      if (typed.tab !== tab) continue;
      // Kept for the next time, as when the device is locked.
      const isCurrent = () => isStillKept(typed);
      await writeTyped(db, typed, {
        now: new Date(typed.at),
        isCurrent,
      }).catch(() => {});
    }
  };
  const locks = browserLocks();
  if (tab === TAB || locks === undefined) return writeAll();
  if (awaited.has(tab)) return;
  awaited.add(tab);
  try {
    await locks.request(lockOf(tab), writeAll);
  } finally {
    awaited.delete(tab);
  }
}

async function writeTyped(
  db: LocalDb,
  typed: Omit<TypedText, "baseVersion"> & { baseVersion?: number },
  {
    now,
    start,
    isCurrent = () => true,
  }: {
    now: Date;
    start?: ReturnType<typeof startOfTyping>;
    /** Read in the transaction: the text may have been replaced meanwhile. */
    isCurrent?: () => boolean;
  },
): Promise<string | null> {
  const { todoId, field, text } = typed;
  const seen = start ?? typed;
  const known = { baseVersion: 0, ...typed };
  const stored = await write(
    db,
    async ({ get, update }) => {
      const todo = await get("todos", todoId);
      if (todo === undefined || todo.deletedAt !== null) return text;
      if (!isCurrent()) return todo[field];
      if (await isWrittenSince(db, known)) return todo[field];
      // Nothing of this typing was sent yet: no version of it is set aside.
      if (start !== undefined) {
        start.knownVersion ??= await readKnownVersion(db);
      }
      await update(
        "todos",
        todoId,
        field === "note" ? noteColumn(text) : { title: text },
        seen,
      );
      return (await get("todos", todoId))![field];
    },
    { now },
  );
  // Something else was typed since: it is kept, with what is known of it.
  if (!isStillKept(known)) return stored;
  forgetTypedText(known);
  await forgetWritten(db, known);
  return stored;
}
