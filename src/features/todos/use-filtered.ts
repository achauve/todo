"use client";

import type { PlacedTodo } from "@/lib/local-db/reads";
import { isInFilter, useSpaceFilter } from "@/lib/space-filter";

import { countOpen } from "./day-groups";

export interface Filtered {
  shown: PlacedTodo[];
  /** Name of the space shown alone, or null when all of them are. */
  spaceName: string | null;
  /** What the filter leaves out: how many to do, and in which space. */
  maskedCount: number;
  maskedName: string;
}

/** The todos of a screen, through the filter Pro / Perso / Tout. */
export function useFiltered(todos: readonly PlacedTodo[]): Filtered {
  const filter = useSpaceFilter();
  return {
    shown: todos.filter(({ space }) => isInFilter(filter, space)),
    spaceName: filter === "all" ? null : filter === "pro" ? "Pro" : "Perso",
    maskedCount: countOpen(
      todos.filter(({ space }) => !isInFilter(filter, space)),
    ),
    maskedName: filter === "pro" ? "Perso" : "Pro",
  };
}
