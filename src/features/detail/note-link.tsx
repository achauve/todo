import type { ReactNode } from "react";

/** Opened apart. The address is one of `http` or `https`, checked before. */
export function NoteLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="cursor-pointer py-3.25 font-medium underline underline-offset-3 lg:py-0"
    >
      {children}
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}

/** An address as it is shown: without what every one starts with. */
export const shortAddress = (address: string) =>
  address.replace(/^https?:\/\//i, "");
