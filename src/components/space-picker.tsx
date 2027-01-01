"use client";

import { useId } from "react";

import { SpaceShape } from "@/components/app-shell/space-shape";
import { SPACES, type Space } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

/** Radio buttons drawn as one bar, around their labels. */
export const CHOICES =
  "flex rounded-lg bg-secondary p-0.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring";
export const CHOICE =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-transparent font-medium whitespace-nowrap text-muted-foreground has-checked:border-input has-checked:bg-background has-checked:font-semibold has-checked:text-foreground";

/** Pro or Perso, for one todo or one project. */
export function SpacePicker({
  value,
  onChange,
}: {
  /** Null while it is not known. */
  value: Space | null;
  onChange: (space: Space) => void;
}) {
  const name = useId();
  return (
    <fieldset className={cn(CHOICES, "w-max")}>
      <legend className="sr-only">Espace</legend>
      {SPACES.map((space) => (
        <label
          key={space}
          className={cn(
            CHOICE,
            "px-2 text-sm lg:min-h-7 lg:px-2.5 lg:text-[0.8125rem]",
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={value === space}
            onChange={() => onChange(space)}
          />
          <SpaceShape space={space} isFilled={value === space} />
          {space === "pro" ? "Pro" : "Perso"}
        </label>
      ))}
    </fieldset>
  );
}
