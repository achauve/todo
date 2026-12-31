"use client";

import { setSpaceFilter } from "@/lib/space-filter";

/** « 6 todos Perso masqués » : at the end of a list the filter shortens. */
export function MaskedHint({
  count,
  spaceName,
}: {
  count: number;
  /** The space that does not show. */
  spaceName: string;
}) {
  if (count === 0) return null;
  const many = count > 1;
  return (
    <p className="px-4 py-3 text-sm text-muted-foreground lg:px-0 lg:py-2.5 lg:text-[0.8125rem]">
      {count} {many ? "todos" : "todo"} {spaceName}{" "}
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
