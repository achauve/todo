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
 */
import type { LocalDb } from "./db";
import { updateTodo } from "./gestures";
import { RowNotFoundError } from "./write";
import {
  forgetTypedText,
  readTypedTexts,
  type TextField,
  type TypedText,
} from "./typed-texts-store";

/**
 * Writes a text that was typed. One that the database refuses stays, for the
 * next `writeTypedTexts`.
 */
export async function saveTypedText(
  db: LocalDb,
  todoId: string,
  field: TextField,
  text: string,
): Promise<void> {
  await updateTodo(db, todoId, { [field]: text });
  forgetTypedText(todoId, field, text);
}

/** Writes what a closed page left, or what could not be written. */
export async function writeTypedTexts(db: LocalDb): Promise<void> {
  for (const typed of readTypedTexts()) await writeOne(db, typed);
}

async function writeOne(
  db: LocalDb,
  { todoId, field, text, at }: TypedText,
): Promise<void> {
  try {
    // Deleted since: written after the deletion, the text would be a conflict.
    if ((await db.todos.get(todoId))?.deletedAt === null) {
      await updateTodo(db, todoId, { [field]: text }, { now: new Date(at) });
    }
  } catch (error) {
    // Kept for the next time, as when the device is locked.
    if (!(error instanceof RowNotFoundError)) return;
  }
  forgetTypedText(todoId, field, text);
}
