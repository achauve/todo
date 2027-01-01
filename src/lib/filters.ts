"use client";

import { useSyncExternalStore } from "react";

import type { PlacedTodo } from "./local-db/reads";
import { PRIORITIES, SPACES, type Priority, type Space } from "./model/schema";

/** What the screens show: one space, or both. */
export type SpaceFilter = "all" | Space;

export const SPACE_FILTERS: readonly SpaceFilter[] = ["all", ...SPACES];

/** The two filters, which combine. */
export interface Filters {
  space: SpaceFilter;
  /**
   * In the order of `PRIORITIES`. Empty is « Tout », with the todos without a
   * priority; the three together leave those out.
   */
  priorities: readonly Priority[];
}

export const NO_FILTER: Filters = { space: "all", priorities: [] };

const SPACE_KEY = "todo.space-filter";
const PRIORITY_KEY = "todo.priority-filter";

/** What stands when the browser refuses the storage: for this visit only. */
let unsaved: Filters | null = null;
/** The last ones read, for the same object as long as nothing changes. */
let known = NO_FILTER;
const listeners = new Set<() => void>();

const readSpace = (stored: string | null): SpaceFilter =>
  SPACE_FILTERS.find((filter) => filter === stored) ?? "all";

/** « Tout » for what is not a list of priorities, even in part. */
function readPriorities(stored: string | null): Priority[] {
  const names = stored?.split(",") ?? [];
  const priorities = PRIORITIES.filter((priority) => names.includes(priority));
  return priorities.length === names.length ? priorities : [];
}

/** The filters as they are now, outside of a render. */
export function readFilters(): Filters {
  if (unsaved !== null) return unsaved;
  try {
    const space = readSpace(window.localStorage.getItem(SPACE_KEY));
    const priorities = readPriorities(
      window.localStorage.getItem(PRIORITY_KEY),
    );
    if (
      space !== known.space ||
      priorities.join() !== known.priorities.join()
    ) {
      known = { space, priorities };
    }
    return known;
  } catch {
    return NO_FILTER;
  }
}

function setFilters(changes: Partial<Filters>): void {
  const next = { ...readFilters(), ...changes };
  try {
    window.localStorage.setItem(SPACE_KEY, next.space);
    window.localStorage.setItem(PRIORITY_KEY, next.priorities.join());
    unsaved = null;
  } catch {
    unsaved = next;
  }
  for (const listener of listeners) listener();
}

export const setSpaceFilter = (space: SpaceFilter): void =>
  setFilters({ space });

/** Tout, then Pro, then Perso, then Tout again. */
export function showNextSpaceFilter(): void {
  const next = SPACE_FILTERS.indexOf(readFilters().space) + 1;
  setSpaceFilter(SPACE_FILTERS[next % SPACE_FILTERS.length]!);
}

/** Adds a priority to those shown, or takes it off: the last one leaves « Tout ». */
export function togglePriorityFilter(priority: Priority): void {
  const { priorities } = readFilters();
  setFilters({
    priorities: PRIORITIES.filter(
      (other) => priorities.includes(other) !== (other === priority),
    ),
  });
}

export const showEveryPriority = (): void => setFilters({ priorities: [] });

/** « Tout afficher »: both filters go. */
export const clearFilters = (): void => setFilters(NO_FILTER);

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
 * The filters, the same on every screen and remembered on this device. Read at
 * once, unlike the local database: a screen never shows one filter then
 * another as it opens.
 */
export const useFilters = (): Filters =>
  useSyncExternalStore(subscribe, readFilters, () => NO_FILTER);

/** Whether the projects of a space show. */
export const isSpaceShown = ({ space: filter }: Filters, space: Space | null) =>
  filter === "all" || filter === space;

/** What a filter reads of a todo. */
export type Filtered = Pick<PlacedTodo, "space"> & {
  todo: Pick<PlacedTodo["todo"], "priority">;
};

/**
 * The filters that hide a todo: none when it shows. This alone decides it, for
 * every screen, count and message. `space` is the one `placeOf` gives: a todo
 * whose space is not known yet only shows in « Tout ».
 */
export function hidingFilters(
  filters: Filters,
  { space, todo: { priority } }: Filtered,
): readonly (keyof Filters)[] {
  const { priorities } = filters;
  const isPriorityShown =
    priorities.length === 0 ||
    (priority !== null && priorities.includes(priority));
  return [
    ...(isSpaceShown(filters, space) ? [] : (["space"] as const)),
    ...(isPriorityShown ? [] : (["priorities"] as const)),
  ];
}

export const isTodoShown = (filters: Filters, item: Filtered): boolean =>
  hidingFilters(filters, item).length === 0;
