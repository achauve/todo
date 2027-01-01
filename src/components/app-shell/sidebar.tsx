"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { AddButton } from "@/features/capture/add-button";
import { APP_NAME } from "@/lib/app";

import {
  isCurrent,
  SETTINGS,
  SIDEBAR_SCREENS,
  type Screen,
} from "./navigation";
import { ScreenCount } from "./screen-counts";
import { SpaceFilter } from "./space-filter";
import { SpaceShape } from "./space-shape";
import { SyncRow } from "./sync-status";

/** The navigation on desktop. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-58 flex-none flex-col gap-3 overflow-y-auto border-r border-sidebar-border bg-sidebar px-2.5 pt-3.5 pb-2.5 text-sidebar-foreground lg:flex">
      <p className="flex items-center gap-2 px-2 text-base font-bold tracking-tight">
        <span className="flex gap-0.5">
          <SpaceShape space="pro" />
          <SpaceShape space="perso" isFilled />
        </span>
        {APP_NAME}
      </p>
      <AddButton place="sidebar" />
      <SpaceFilter className="bg-sidebar-accent" />
      <nav aria-label="Écrans">
        {SIDEBAR_SCREENS.map((screen) => (
          <SidebarLink key={screen.href} screen={screen} />
        ))}
      </nav>
      <div className="mt-auto">
        <SyncRow className="px-2 py-1.5" />
        <nav aria-label="Compte">
          <SidebarLink screen={SETTINGS} />
        </nav>
      </div>
    </aside>
  );
}

function SidebarLink({ screen }: { screen: Screen }) {
  const pathname = usePathname();
  return (
    <Link
      href={screen.href}
      aria-current={isCurrent(screen, pathname) ? "page" : undefined}
      className="group flex min-h-7.5 items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold"
    >
      <screen.icon
        aria-hidden="true"
        className="size-4.25 flex-none text-muted-foreground group-aria-[current=page]:text-inherit"
      />
      <span className="min-w-0 flex-1 truncate">{screen.label}</span>
      <ScreenCount
        screen={screen}
        className="font-normal text-muted-foreground tabular-nums"
      />
    </Link>
  );
}
