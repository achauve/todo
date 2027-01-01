"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { AddButton } from "@/features/capture/add-button";
import { APP_NAME } from "@/lib/app";
import { useConflictCount } from "@/lib/local-db/use-conflict-count";
import { listProjects, useProjects } from "@/lib/local-db/use-projects";
import { SPACES } from "@/lib/model/schema";
import { isInFilter, useSpaceFilter } from "@/lib/space-filter";
import { cn } from "@/lib/utils";

import {
  CONFLICTS,
  isCurrent,
  projectHref,
  PROJECTS,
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
        <Suspense fallback={<ScreenLinks projectId={null} />}>
          <ScreensAndProjects />
        </Suspense>
      </nav>
      <div className="mt-auto">
        <SyncRow className="px-2 py-1.5" />
        <nav aria-label="Compte">
          <SidebarLink
            screen={SETTINGS}
            isOpen={isCurrent(SETTINGS, usePathname())}
          />
        </nav>
      </div>
    </aside>
  );
}

/** The address says which project is open: it is known in the browser only. */
function ScreensAndProjects() {
  const isInProjects = isCurrent(PROJECTS, usePathname());
  const id = useSearchParams().get("id");
  const projectId = isInProjects ? id : null;
  return (
    <>
      <ScreenLinks projectId={projectId} />
      <ProjectLinks projectId={projectId} />
    </>
  );
}

function ScreenLinks({ projectId }: { projectId: string | null }) {
  const pathname = usePathname();
  const conflictCount = useConflictCount();
  const screens =
    conflictCount === 0
      ? SIDEBAR_SCREENS
      : SIDEBAR_SCREENS.flatMap((screen) =>
          screen === PROJECTS ? [CONFLICTS, screen] : [screen],
        );
  return screens.map((screen) => (
    <SidebarLink
      key={screen.href}
      screen={screen}
      count={screen === CONFLICTS ? conflictCount : undefined}
      isOpen={
        isCurrent(screen, pathname) &&
        (screen !== PROJECTS || projectId === null)
      }
    />
  ));
}

/** Those of the filter, neither deleted nor archived. */
function ProjectLinks({ projectId }: { projectId: string | null }) {
  const projects = listProjects(useProjects());
  const filter = useSpaceFilter();
  const shown = SPACES.filter((space) => isInFilter(filter, space)).flatMap(
    (space) => projects.filter((project) => project.space === space),
  );
  if (shown.length === 0) return null;
  return (
    <ul aria-label="Projets">
      {shown.map(({ id, name, space }) => (
        <li key={id}>
          <Link
            href={projectHref(id)}
            aria-current={id === projectId ? "page" : undefined}
            className="flex min-h-7.5 items-center gap-2 rounded-md pr-2 pl-5 hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold"
          >
            <SpaceShape space={space} className="mx-0.5 size-2.5" />
            <span className="truncate">{name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const COUNT = "font-normal text-muted-foreground tabular-nums";

function SidebarLink({
  screen,
  isOpen,
  count,
}: {
  screen: Screen;
  isOpen: boolean;
  /** For a screen that does not count todos. */
  count?: number;
}) {
  return (
    <Link
      href={screen.href}
      aria-current={isOpen ? "page" : undefined}
      className={cn(
        "group flex min-h-7.5 items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold",
        screen === PROJECTS && "mt-2.5",
      )}
    >
      <screen.icon
        aria-hidden="true"
        className={cn(
          "size-4.25 flex-none",
          screen === CONFLICTS
            ? "text-warning"
            : "text-muted-foreground group-aria-[current=page]:text-inherit",
        )}
      />
      <span className="min-w-0 flex-1 truncate">{screen.label}</span>
      {count === undefined ? (
        <ScreenCount screen={screen} className={COUNT} />
      ) : (
        <>
          {" "}
          <span className={COUNT}>{count}</span>
        </>
      )}
    </Link>
  );
}
