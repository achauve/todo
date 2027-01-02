"use client";

/**
 * Where ./typed-texts keeps what is typed: `localStorage`, written before the
 * call returns. Each tab has its own keys, so that none writes over the text
 * of another one.
 */
import { newId } from "@/lib/model/ids";

import type { LocalDb } from "./db";

export type TextField = "title" | "note";

export interface TypedText {
  todoId: string;
  field: TextField;
  text: string;
  /** Time of the last key. */
  at: string;
  /** `serverVersion` of the todo that the person saw when they started. */
  baseVersion: number;
  /** What the device had received then, once it is read. */
  knownVersion?: number;
  /** The tab where it is typed. */
  tab: string;
}

const PREFIX = "todo.typed.";

/** This tab, until it is closed or loaded again. */
export const TAB = newId();

type Place = Pick<TypedText, "todoId" | "field" | "tab">;
const keyOf = ({ tab, todoId, field }: Place) =>
  `${PREFIX}${tab}.${todoId}.${field}`;
const keys = () =>
  Object.keys(window.localStorage).filter((key) => key.startsWith(PREFIX));

/** What every tab keeps, the oldest first. */
export function readTypedTexts(): TypedText[] {
  try {
    return keys()
      .map((key) => window.localStorage.getItem(key))
      .filter((stored) => stored !== null)
      .map((stored) => JSON.parse(stored) as TypedText)
      .sort((a, b) => (a.at < b.at ? -1 : 1));
  } catch {
    return [];
  }
}

/** What this tab keeps for a field: it is not in the local database yet. */
export const typedTextOf = (
  todoId: string,
  field: TextField,
): TypedText | undefined =>
  readTypedTexts().find(
    (typed) =>
      typed.tab === TAB && typed.todoId === todoId && typed.field === field,
  );

/**
 * What was on the screen when the person started to type in a field of this
 * tab. What comes from another device is hidden by what they type: they know
 * nothing of it until the field is left.
 */
const started = new Map<
  string,
  Pick<TypedText, "baseVersion" | "knownVersion">
>();
const fieldOf = (todoId: string, field: TextField) => `${todoId}.${field}`;

export const startOfTyping = (todoId: string, field: TextField) =>
  started.get(fieldOf(todoId, field));

/** The field is left: the next text is typed on what it shows then. */
export const endTyping = (todoId: string, field: TextField): void =>
  void started.delete(fieldOf(todoId, field));

/** In place of what this tab kept. A title left empty is not one. */
export function keepTypedText(
  todo: { id: string; serverVersion: number | null },
  field: TextField,
  text: string,
): void {
  const place = { todoId: todo.id, field, tab: TAB };
  const start = startOfTyping(todo.id, field) ?? {
    baseVersion:
      typedTextOf(todo.id, field)?.baseVersion ?? todo.serverVersion ?? 0,
  };
  started.set(fieldOf(todo.id, field), start);
  if (field === "title" && text.trim() === "") return erase(place);
  try {
    const typed: TypedText = {
      ...place,
      text,
      at: new Date().toISOString(),
      ...start,
    };
    window.localStorage.setItem(keyOf(place), JSON.stringify(typed));
  } catch {
    // Refused: the text still goes to the database, a moment later. The one
    // before must not come back over it.
    erase(place);
  }
}

function erase(place: Place): void {
  try {
    window.localStorage.removeItem(keyOf(place));
  } catch {
    // Refused: nothing was stored either.
  }
}

/** Whether nothing else was typed since, nor written. */
export const isStillKept = (typed: TypedText): boolean =>
  readTypedTexts().some(
    (other) =>
      keyOf(other) === keyOf(typed) &&
      other.text === typed.text &&
      other.at === typed.at,
  );

export const forgetTypedText = (typed: TypedText): void => erase(typed);

export function clearTypedTexts(): void {
  started.clear();
  try {
    for (const key of keys()) window.localStorage.removeItem(key);
  } catch {
    // Refused: nothing was stored either.
  }
}

/*
 * When this device last wrote a text that a tab still keeps: that tab may have
 * been closed before, and its text is then the older one. In the database, in
 * the transaction of the write.
 */
const writtenKey = (typed: Place) => `written:${keyOf(typed)}`;

export async function noteWritten(
  db: LocalDb,
  todoId: string,
  fields: object,
  now: string,
): Promise<void> {
  for (const typed of readTypedTexts()) {
    if (typed.todoId === todoId && Object.hasOwn(fields, typed.field)) {
      await db.meta.put({ key: writtenKey(typed), value: now });
    }
  }
}

export async function isWrittenSince(
  db: LocalDb,
  typed: TypedText,
): Promise<boolean> {
  const written = (await db.meta.get(writtenKey(typed)))?.value;
  return typeof written === "string" && written > typed.at;
}

export const forgetWritten = (db: LocalDb, typed: TypedText) =>
  db.meta.delete(writtenKey(typed));
