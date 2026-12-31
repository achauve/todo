"use client";

import {
  setSpaceFilter,
  SPACE_FILTERS,
  useSpaceFilter,
  type SpaceFilter as Filter,
} from "@/lib/space-filter";
import { cn } from "@/lib/utils";

import { SpaceShape } from "./space-shape";

const LABELS: Record<Filter, string> = {
  all: "Tout",
  pro: "Pro",
  perso: "Perso",
};

/** Tout / Pro / Perso: under the title on mobile, in the sidebar on desktop. */
export function SpaceFilter({ className }: { className?: string }) {
  const current = useSpaceFilter();
  return (
    <div
      role="group"
      aria-label="Espace affiché"
      className={cn("flex rounded-lg bg-secondary p-0.5", className)}
    >
      {SPACE_FILTERS.map((filter) => (
        <button
          key={filter}
          type="button"
          aria-pressed={filter === current}
          onClick={() => setSpaceFilter(filter)}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 text-[0.9375rem] font-medium text-muted-foreground aria-pressed:border-input aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:text-foreground lg:min-h-7 lg:px-1 lg:text-[0.8125rem]"
        >
          {filter === "all" ? null : (
            <SpaceShape space={filter} isFilled={filter === current} />
          )}
          {LABELS[filter]}
        </button>
      ))}
    </div>
  );
}
