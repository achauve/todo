import type { Space } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

/**
 * The shape says the space, without relying on the colour: a square for Pro, a
 * disc for Perso. Always next to its name: it says nothing by itself.
 */
export function SpaceShape({
  space,
  isFilled = false,
  className,
}: {
  space: Space;
  isFilled?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-3 flex-none border-2",
        space === "pro"
          ? "rounded-[2px] border-pro"
          : "rounded-full border-perso",
        isFilled && (space === "pro" ? "bg-pro" : "bg-perso"),
        className,
      )}
    />
  );
}
