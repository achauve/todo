import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** A key of the keyboard. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-block min-w-5 rounded-sm border border-border bg-background px-1.25 text-center font-sans text-xs/4.5 font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
