"use client";

import type { ReactNode } from "react";

import { PriorityMark } from "@/features/todos/priority-mark";
import {
  setSpaceFilter,
  showEveryPriority,
  SPACE_FILTERS,
  togglePriorityFilter,
  useFilters,
  type SpaceFilter as Filter,
} from "@/lib/filters";
import { PRIORITIES } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import { SpaceShape } from "./space-shape";

const LABELS: Record<Filter, string> = {
  all: "Tout",
  pro: "Pro",
  perso: "Perso",
};

/**
 * The space and the priorities: under the title on mobile, on one line from
 * 375 px, and in the sidebar on desktop.
 */
export function Filters({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "grid gap-1 min-[23.4375rem]:max-lg:grid-cols-[minmax(0,1fr)_auto] min-[23.4375rem]:max-lg:items-center min-[23.4375rem]:max-lg:gap-2 lg:gap-1.5",
        className,
      )}
    >
      <SpaceFilter />
      <PriorityFilter />
    </div>
  );
}

/** Tout / Pro / Perso: a bar, for a single choice. */
function SpaceFilter() {
  const { space: current } = useFilters();
  return (
    <div
      role="group"
      aria-label="Espace affiché"
      className="flex rounded-lg bg-secondary p-0.5 lg:bg-sidebar-accent"
    >
      {SPACE_FILTERS.map((filter) => (
        <button
          key={filter}
          type="button"
          // The other « Tout » is the one of the priorities.
          aria-label={filter === "all" ? "Tout, Pro et Perso" : undefined}
          aria-pressed={filter === current}
          onClick={() => setSpaceFilter(filter)}
          className="flex min-h-11 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 text-[0.9375rem] font-medium text-muted-foreground aria-pressed:border-input aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:text-foreground min-[23.4375rem]:max-lg:px-0 min-[23.4375rem]:max-lg:text-sm lg:min-h-7 lg:min-w-0 lg:px-1 lg:text-[0.8125rem]"
        >
          {filter === "all" ? null : (
            <SpaceShape
              space={filter}
              isFilled={filter === current}
              className="min-[23.4375rem]:max-lg:hidden"
            />
          )}
          {LABELS[filter]}
        </button>
      ))}
    </div>
  );
}

/** Tout, or some of P0, P1 and P2: boxes apart, as several can be chosen. */
export function PriorityFilter({ className }: { className?: string }) {
  const { priorities } = useFilters();
  return (
    <div
      role="group"
      aria-label="Priorités affichées"
      className={cn("flex gap-1", className)}
    >
      <Box
        label="Tout, avec ou sans priorité"
        isPressed={priorities.length === 0}
        onClick={showEveryPriority}
        // Thin, as for the space: it filters nothing.
        className="aria-pressed:border aria-pressed:border-input aria-pressed:font-semibold"
      >
        Tout
      </Box>
      {PRIORITIES.map((priority) => {
        const isPressed = priorities.includes(priority);
        return (
          <Box
            key={priority}
            label={`Priorité ${priority}`}
            isPressed={isPressed}
            onClick={() => togglePriorityFilter(priority)}
          >
            <PriorityMark
              priority={priority}
              className={
                isPressed
                  ? undefined
                  : "border-transparent bg-transparent text-muted-foreground"
              }
            />
          </Box>
        );
      })}
    </div>
  );
}

function Box({
  label,
  isPressed,
  onClick,
  className,
  children,
}: {
  label: string;
  isPressed: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      onClick={onClick}
      className={cn(
        "grid h-11 min-w-11 flex-1 place-items-center rounded-md border border-transparent bg-secondary text-[0.9375rem] font-medium text-muted-foreground aria-pressed:border-2 aria-pressed:border-foreground aria-pressed:bg-background aria-pressed:text-foreground min-[23.4375rem]:max-lg:text-sm lg:h-7.5 lg:min-w-0 lg:bg-sidebar-accent lg:text-[0.8125rem]",
        className,
      )}
    >
      {children}
    </button>
  );
}
