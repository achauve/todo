"use client";

import { useSyncExternalStore } from "react";

import { SPACES, type Space } from "./model/schema";

/** What the screens show: one space, or both. */
export type SpaceFilter = "all" | Space;

export const SPACE_FILTERS: readonly SpaceFilter[] = ["all", ...SPACES];

const STORAGE_KEY = "todo.space-filter";

/** What stands when the browser refuses the storage: for this visit only. */
let unsaved: SpaceFilter | null = null;
const listeners = new Set<() => void>();

function read(): SpaceFilter {
  if (unsaved !== null) return unsaved;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return SPACE_FILTERS.find((filter) => filter === stored) ?? "all";
  } catch {
    return "all";
  }
}

export function setSpaceFilter(filter: SpaceFilter): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, filter);
    unsaved = null;
  } catch {
    unsaved = filter;
  }
  for (const listener of listeners) listener();
}

/** Tout, then Pro, then Perso, then Tout again. */
export function showNextSpaceFilter(): void {
  const next = SPACE_FILTERS.indexOf(read()) + 1;
  setSpaceFilter(SPACE_FILTERS[next % SPACE_FILTERS.length]!);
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

/**
 * The filter Tout / Pro / Perso, the same on every screen and remembered on
 * this device. Read at once, unlike the local database: a screen never shows
 * one filter then another as it opens.
 */
export function useSpaceFilter(): SpaceFilter {
  return useSyncExternalStore(subscribe, read, () => "all");
}

/**
 * Whether the filter lets a todo or a project through. `space` is the one
 * `placeOf` gives: a todo whose space is not known yet only shows in « Tout ».
 */
export function isInFilter(filter: SpaceFilter, space: Space | null): boolean {
  return filter === "all" || filter === space;
}
