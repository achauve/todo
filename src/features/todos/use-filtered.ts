"use client";

import { useToday } from "@/lib/dates/use-today";
import { isTodoShown, useFilters, type Filters } from "@/lib/filters";
import type { PlacedTodo } from "@/lib/local-db/reads";

import { countLate, countOpen } from "./day-groups";

/** What the filters leave out of a screen. */
export interface Masked {
  count: number;
  /** Of these, those that are late. */
  lateCount: number;
  /** Those that the screen applies. */
  filters: Filters;
}

/**
 * The todos of a screen, through the filters. `count` says how many of those
 * left out are worth a word: the ones to do. In a project, whose space is
 * known, only the priority filters.
 */
export function useFiltered(
  todos: readonly PlacedTodo[],
  {
    count = countOpen,
    isInProject = false,
  }: {
    count?: (todos: readonly PlacedTodo[]) => number;
    isInProject?: boolean;
  } = {},
): { shown: PlacedTodo[]; masked: Masked } {
  const today = useToday();
  const chosen = useFilters();
  const filters: Filters = isInProject ? inProject(chosen) : chosen;
  const hidden = todos.filter((item) => !isTodoShown(filters, item));
  return {
    shown: todos.filter((item) => isTodoShown(filters, item)),
    masked: {
      count: count(hidden),
      lateCount: countLate(hidden, today),
      filters,
    },
  };
}

/** What applies on the screen of a project. */
export const inProject = (filters: Filters): Filters => ({
  ...filters,
  space: "all",
});

export const countAll = (todos: readonly PlacedTodo[]): number => todos.length;
