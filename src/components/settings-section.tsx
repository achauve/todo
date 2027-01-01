import { useId, type ReactNode } from "react";

/** A line of the settings: what it is, then its button. */
export const SETTING = "flex items-center gap-3 border-b border-border py-2.5";

/** A part of the settings, under its title. */
export function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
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
