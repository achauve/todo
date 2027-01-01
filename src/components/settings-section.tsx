import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A line of the settings: what it is, then its button. */
export const SETTING = "flex items-center gap-3 border-b border-border py-2.5";

/**
 * A part of the settings, under its title. In the first column of a large
 * screen, unless `className` says otherwise.
 */
export function SettingsSection({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("wide:col-start-1", className)}>
      <h2
        id={id}
        className="mb-2 border-b border-border py-1.5 text-sm font-semibold has-[+div]:mb-0 has-[+ul]:mb-0"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}
