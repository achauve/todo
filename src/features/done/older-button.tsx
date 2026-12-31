"use client";

import { useState } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";

const STEP = 100;

/** Shows the first ones of a long list of done todos, and more on demand. */
export function useFirstOnes<Item>(items: readonly Item[]) {
  const [limit, setLimit] = useState(STEP);
  return {
    first: items.slice(0, limit),
    hasMore: items.length > limit,
    showMore: () => setLimit(limit + STEP),
  };
}

/**
 * « Afficher les plus anciens ». The first of the rows it adds takes the
 * focus: the button goes further down, or away. `list` holds the rows; those
 * done come last in it.
 */
export function OlderButton({
  list,
  onShow,
}: {
  list: React.RefObject<HTMLElement | null>;
  onShow: () => void;
}) {
  const rows = () =>
    list.current?.querySelectorAll<HTMLElement>('[role="checkbox"]');
  return (
    <div className="flex p-4 lg:px-0">
      <Button
        variant="outline"
        className="max-lg:flex-1"
        onClick={() => {
          const count = rows()?.length ?? 0;
          flushSync(onShow);
          rows()?.[count]?.focus({ preventScroll: true });
        }}
      >
        Afficher les plus anciens
      </Button>
    </div>
  );
}
