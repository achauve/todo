import type { Priority } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

const MARK =
  "inline-block min-w-7 flex-none rounded-[4px] border-[1.5px] px-1 text-center text-xs/4 font-bold";
const MUTED = "border-input text-muted-foreground";
const LOOKS: Record<Priority, string> = {
  P0: "border-foreground bg-foreground text-background",
  P1: "border-foreground text-foreground",
  P2: MUTED,
};

/** P0, P1 or P2: a text, without a color, as the colors say late and spaces. */
export function PriorityMark({
  priority,
  isDone = false,
  isHidden,
  className,
}: {
  priority: Priority;
  /** From the screen readers, where the text around says it in full. */
  isHidden?: boolean;
  isDone?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden={isHidden}
      className={cn(MARK, isDone ? MUTED : LOOKS[priority], className)}
    >
      {priority}
    </span>
  );
}

/** Where a priority can be given, and there is none. */
export function NoPriorityMark() {
  return (
    <span aria-hidden="true" className={cn(MARK, MUTED, "border-dashed")}>
      P
    </span>
  );
}

/** What each one does to the order of a list. */
export const PRIORITY_HINTS: Record<Priority, string> = {
  P0: "En premier",
  P1: "Après les P0",
  P2: "Après les P1",
};
