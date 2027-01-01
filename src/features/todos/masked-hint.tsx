"use client";

import { EmptyState } from "@/components/app-shell/empty-state";
import { Button } from "@/components/ui/button";
import { clearFilters } from "@/lib/filters";

import { maskedText } from "./filter-text";
import type { Masked } from "./use-filtered";

interface Props {
  masked: Masked;
  /** What is left out, in the singular. */
  noun?: string;
}

/** « 6 todos Perso masqués » : at the end of a list the filters shorten. */
export function MaskedHint({ masked, noun }: Props) {
  if (masked.count === 0) return null;
  return (
    <p className="px-4 py-3 text-sm text-muted-foreground lg:px-0 lg:py-2.5 lg:text-[0.8125rem]">
      {maskedText(masked, { noun })}{" "}
      <button
        type="button"
        onClick={clearFilters}
        className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-3 lg:min-h-6"
      >
        Tout afficher
      </button>
    </p>
  );
}

/** The screen is empty only because of the filters. */
export function MaskedEmptyState({
  title,
  masked,
  noun,
}: Props & { title: string }) {
  return (
    <EmptyState
      title={title}
      action={
        <Button variant="outline" onClick={clearFilters}>
          Tout afficher
        </Button>
      }
    >
      {maskedText(masked, { noun, isSentence: true })}
    </EmptyState>
  );
}
