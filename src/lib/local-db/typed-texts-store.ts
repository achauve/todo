"use client";

/** Where ./typed-texts keeps what is typed. Written before the call returns. */
export type TextField = "title" | "note";

export interface TypedText {
  todoId: string;
  field: TextField;
  text: string;
  /** When it was typed. */
  at: string;
}

const STORAGE_KEY = "todo.typed-texts";

export function readTypedTexts(): TypedText[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? [] : (JSON.parse(stored) as TypedText[]);
  } catch {
    return [];
  }
}

function store(texts: readonly TypedText[]): void {
  try {
    if (texts.length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(texts));
  } catch {
    // Refused: the text still goes to the database, a moment later.
  }
}

const others = (todoId: string, field: TextField) =>
  readTypedTexts().filter(
    (typed) => typed.todoId !== todoId || typed.field !== field,
  );

/** In place of what was typed before. A title left empty is not one. */
export function keepTypedText(
  todoId: string,
  field: TextField,
  text: string,
): void {
  const rest = others(todoId, field);
  store(
    field === "title" && text.trim() === ""
      ? rest
      : [...rest, { todoId, field, text, at: new Date().toISOString() }],
  );
}

/** Once written, unless something else was typed since. */
export function forgetTypedText(
  todoId: string,
  field: TextField,
  text: string,
): void {
  const isStill = readTypedTexts().some(
    (typed) =>
      typed.todoId === todoId && typed.field === field && typed.text === text,
  );
  if (isStill) store(others(todoId, field));
}

export const clearTypedTexts = (): void => store([]);
