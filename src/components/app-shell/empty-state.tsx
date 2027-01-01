import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** What a screen shows when it has nothing to list. */
export function EmptyState({
  title,
  isComplete = false,
  action,
  children,
}: {
  title: string;
  /** Empty because everything is done, not because there was nothing. */
  isComplete?: boolean;
  /** The way out, under the text. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="px-4 pt-12 pb-6 lg:pt-16 lg:pl-8 wide:mx-auto wide:w-xl wide:max-w-full wide:px-8 wide:pt-[18vh]">
      <div aria-hidden="true" className="mb-4 flex gap-1.5">
        <span
          className={cn(
            "size-6 rounded-[2px] border-2 border-input",
            isComplete && "border-pro bg-pro",
          )}
        />
        <span
          className={cn(
            "size-6 rounded-full border-2 border-input",
            isComplete && "border-perso bg-perso",
          )}
        />
      </div>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 max-w-lg text-muted-foreground">{children}</p>
      {action === undefined ? null : <div className="mt-5">{action}</div>}
    </section>
  );
}
