"use client";

import type { PlacedTodo } from "@/lib/local-db/reads";
import { isInFilter, useSpaceFilter } from "@/lib/space-filter";

import { countOpen } from "./day-groups";

export interface Filtered {
  shown: PlacedTodo[];
  /** Name of the space shown alone, or null when all of them are. */
  spaceName: string | null;
  /** What the filter leaves out: how many (`count`), and in which space. */
  maskedCount: number;
  maskedName: string;
}

/**
 * The todos of a screen, through the filter Pro / Perso / Tout. `count` says
 * how many of those left out are worth a word: the ones to do.
 */
export function useFiltered(
  todos: readonly PlacedTodo[],
  count: (todos: readonly PlacedTodo[]) => number = countOpen,
): Filtered {
  const filter = useSpaceFilter();
  return {
    shown: todos.filter(({ space }) => isInFilter(filter, space)),
    spaceName: filter === "all" ? null : filter === "pro" ? "Pro" : "Perso",
    maskedCount: count(todos.filter(({ space }) => !isInFilter(filter, space))),
    maskedName: filter === "pro" ? "Perso" : "Pro",
  };
}
