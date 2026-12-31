/**
 * Moves the todos of quick capture to the local database. A todo is stored in
 * ./capture-store first: one that a closed page left there is written when the
 * application opens again, once.
 */
import { newId } from "@/lib/model/ids";
import type { Space } from "@/lib/model/schema";
import { TABLE_NAMES } from "@/lib/model/tables";

import {
  readCapture,
  updateCapture,
  type CaptureDraft,
  type CapturedTodo,
} from "./capture-store";
import type { LocalDb } from "./db";
import { DeviceLockedError } from "./device";
import { createTodo, deleteTodo, type NewTodo } from "./gestures";

/**
 * Adds a todo, in place of its draft. Nothing can be lost once this returns;
 * `done` says whether the database took it.
 */
export function addCaptured(
  db: LocalDb,
  { todo, space, draft }: { todo: NewTodo; space: Space; draft: CaptureDraft },
): { id: string; done: Promise<boolean> } {
  const captured: CapturedTodo = {
    id: newId(),
    at: new Date().toISOString(),
    todo,
    draft,
  };
  updateCapture({
    draft: null,
    lastSpace: space,
    waiting: [...readCapture().waiting, captured],
  });
  return { id: captured.id, done: writeOne(db, captured) };
}

/**
 * Writes what a closed page left. False when something could not be written:
 * its text is then in the draft.
 */
export async function writeWaiting(db: LocalDb): Promise<boolean> {
  let isDone = true;
  for (const captured of readCapture().waiting) {
    isDone = (await writeOne(db, captured)) && isDone;
  }
  return isDone;
}

async function writeOne(db: LocalDb, captured: CapturedTodo): Promise<boolean> {
  const { id, at, todo, draft } = captured;
  try {
    await db.transaction(
      "rw",
      // The scope of `write`, whose transaction joins this one.
      [...TABLE_NAMES.map((name) => db.table(name)), db.mutations, db.meta],
      async () => {
        // Written already, by another tab or before the page closed.
        if ((await db.todos.get(id)) !== undefined) return;
        await createTodo(db, todo, { id, now: new Date(at) });
      },
    );
  } catch (error) {
    // Written once the device opens again.
    if (error instanceof DeviceLockedError) return false;
    const { draft: current, waiting } = readCapture();
    updateCapture({
      waiting: waiting.filter((other) => other.id !== id),
      draft:
        current === null || current.title.trim() === ""
          ? draft
          : { ...draft, title: `${draft.title} ${current.title}` },
    });
    return false;
  }
  updateCapture({
    waiting: readCapture().waiting.filter((other) => other.id !== id),
  });
  return true;
}

/**
 * « Annuler » after an addition: the todo goes, and what was typed comes back
 * unless something else is being typed.
 */
export async function undoCaptured(
  db: LocalDb,
  id: string,
  draft: CaptureDraft,
): Promise<void> {
  await deleteTodo(db, id);
  if ((readCapture().draft?.title ?? "").trim() === "") {
    updateCapture({ draft });
  }
}
