"use client";

import { EmptyState } from "@/components/app-shell/empty-state";
import { Button } from "@/components/ui/button";
import { setSpaceFilter } from "@/lib/space-filter";

interface Masked {
  count: number;
  /** The space that does not show. */
  spaceName: string;
  /** What is left out, in the singular. */
  noun?: string;
}

/** « 6 todos Perso masqués » : at the end of a list the filter shortens. */
export function MaskedHint({ count, spaceName, noun = "todo" }: Masked) {
  if (count === 0) return null;
  const many = count > 1;
  return (
    <p className="px-4 py-3 text-sm text-muted-foreground lg:px-0 lg:py-2.5 lg:text-[0.8125rem]">
      {count} {many ? `${noun}s` : noun} {spaceName}{" "}
      {many ? "masqués" : "masqué"} par le filtre.{" "}
      <button
        type="button"
        onClick={() => setSpaceFilter("all")}
        className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-3 lg:min-h-6"
      >
        Tout afficher
      </button>
    </p>
  );
}

/** The screen is empty only because of the filter. */
export function MaskedEmptyState({
  title,
  count,
  spaceName,
  noun = "todo",
}: Masked & { title: string }) {
  const many = count > 1;
  return (
    <EmptyState
      title={title}
      action={
        <Button variant="outline" onClick={() => setSpaceFilter("all")}>
          Tout afficher
        </Button>
      }
    >
      {count} {many ? `${noun}s` : noun} en {spaceName}{" "}
      {many ? "sont masqués" : "est masqué"} par le filtre.
    </EmptyState>
  );
}
