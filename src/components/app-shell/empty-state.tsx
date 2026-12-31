import type { ReactNode } from "react";

/** What a screen shows when it has nothing to list. */
export function EmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="px-4 pt-12 pb-6 lg:pt-16 lg:pl-8">
      <div aria-hidden="true" className="mb-4 flex gap-1.5">
        <span className="size-6 rounded-[2px] border-2 border-input" />
        <span className="size-6 rounded-full border-2 border-input" />
      </div>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 max-w-lg text-muted-foreground">{children}</p>
    </section>
  );
}
