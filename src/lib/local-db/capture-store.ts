"use client";

/**
 * What quick capture must not lose: the todo being typed, and the ones added
 * that the local database does not hold yet.
 *
 * IndexedDB answers later: a page closed right after a key loses what it had
 * not written. `localStorage` is written before the call returns, so this
 * comes first and the database follows (./capture). It is erased with the
 * database (./device).
 */
import { useSyncExternalStore } from "react";

import type { CivilDate } from "@/lib/model/civil-date";
import type { Priority, Space } from "@/lib/model/schema";

import type { NewTodo } from "./gestures";

/** What the person typed and chose; what follows from it is not here. */
export interface CaptureDraft {
  title: string;
  /** Words of the title they refused, as typed: dates, a priority. */
  ignored: string[];
  /** Null when they took the date off; undefined when they chose nothing. */
  plannedOn?: CivilDate | null;
  dueOn: CivilDate | null;
  /** Null when they took it off; undefined when they chose nothing. */
  priority?: Priority | null;
  space: Space | null;
  projectId: string | null;
}

/** A todo added, on its way to the local database. */
export interface CapturedTodo {
  /** Its identifier there, which tells whether it got there. */
  id: string;
  /** When it was added. */
  at: string;
  todo: NewTodo;
  /** What it was typed as. */
  draft: CaptureDraft;
}

export interface CaptureState {
  draft: CaptureDraft | null;
  /** Space of the last todo added. */
  lastSpace: Space | null;
  waiting: CapturedTodo[];
}

const STORAGE_KEY = "todo.capture";
const NOTHING: CaptureState = { draft: null, lastSpace: null, waiting: [] };

let known: { stored: string | null; state: CaptureState } = {
  stored: null,
  state: NOTHING,
};
/** What stands when the browser refuses the storage: for this visit only. */
let unsaved: CaptureState | null = null;
const listeners = new Set<() => void>();

/** The same object as long as nothing changes. */
export function readCapture(): CaptureState {
  if (unsaved !== null) return unsaved;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== known.stored) {
      known = {
        stored,
        state: stored === null ? NOTHING : (JSON.parse(stored) as CaptureState),
      };
    }
    return known.state;
  } catch {
    return NOTHING;
  }
}

/** Stored when it returns; false when the browser refuses to. */
export function updateCapture(changes: Partial<CaptureState>): boolean {
  const state = { ...readCapture(), ...changes };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    unsaved = null;
  } catch {
    unsaved = state;
  }
  notify();
  return unsaved === null;
}

export function clearCapture(): void {
  unsaved = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Refused: nothing was stored either.
  }
  notify();
}

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Changed in another tab.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useCaptureState = (): CaptureState =>
  useSyncExternalStore(subscribe, readCapture, () => NOTHING);
