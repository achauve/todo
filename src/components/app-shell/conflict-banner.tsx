"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { useConflictCount } from "@/lib/local-db/use-conflict-count";

import { CONFLICTS } from "./navigation";

/** Under the title, on mobile: the sidebar has its own entry. */
export function ConflictBanner() {
  const count = useConflictCount();
  if (count === 0) return null;
  return (
    <Link
      href={CONFLICTS.href}
      className="flex min-h-11 items-center gap-2 bg-warning-soft px-4 text-[0.9375rem] font-semibold lg:hidden"
    >
      <CONFLICTS.icon
        aria-hidden="true"
        className="size-4 flex-none text-warning"
      />
      <span className="flex-1">
        {count} {count > 1 ? "conflits" : "conflit"} à trier
      </span>
      <ChevronRight aria-hidden="true" className="size-4 flex-none" />
    </Link>
  );
}
