"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { UpdateNotice } from "@/components/pwa/update-notice";
import type { Project } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import { ConflictBanner } from "./conflict-banner";
import { PROJECTS } from "./navigation";
import { SearchLink } from "./search-link";
import { SpaceFilter } from "./space-filter";
import { SpaceShape } from "./space-shape";
import { SyncBanner, useShownSync } from "./sync-status";

/** What comes under the first line of a header. */
export function HeaderNotices({
  hasFilter = true,
  hasConflicts = true,
}: {
  hasFilter?: boolean;
  hasConflicts?: boolean;
}) {
  const { status } = useShownSync();
  return (
    <>
      <SyncBanner />
      <UpdateNotice isRequired={status === "outdated"} />
      {hasConflicts ? <ConflictBanner /> : null}
      {hasFilter ? <SpaceFilter className="mx-4 mt-1 mb-2 lg:hidden" /> : null}
    </>
  );
}

/**
 * The top of every screen: its title, the way to the search, what the person
 * should know (offline, new version) and, on mobile, the filter.
 */
export function PageHeader({
  title,
  detail,
  hasSearch = true,
  hasFilter = true,
  hasConflicts = true,
  project,
  action,
}: {
  title: string;
  /** Next to the title: the day, a number of todos. */
  detail?: ReactNode;
  hasSearch?: boolean;
  /** Off where nothing depends on the space. */
  hasFilter?: boolean;
  /** Off on the screen of the conflicts, which would lead to itself. */
  hasConflicts?: boolean;
  /** For the screen of one project: its shape, and the way back to all. */
  project?: Project;
  /** At the end of the line. */
  action?: ReactNode;
}) {
  return (
    <>
      <header
        className={cn(
          "flex min-h-11 items-center pt-[calc(0.375rem+env(safe-area-inset-top))] pr-1 pl-4 lg:min-h-14 lg:p-0",
          project && "pl-1",
        )}
      >
        {project === undefined ? null : (
          <Link
            href={PROJECTS.href}
            aria-label="Retour aux projets"
            className="grid size-11 flex-none place-items-center rounded-md text-muted-foreground hover:bg-accent lg:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-5 stroke-[1.75]" />
          </Link>
        )}
        <h1
          className={cn(
            "flex min-h-11 min-w-0 flex-1 items-center text-2xl font-bold tracking-tight wrap-anywhere lg:text-xl",
            project && "text-xl/6.5",
          )}
        >
          {project === undefined ? null : (
            <SpaceShape space={project.space} isFilled className="mx-2" />
          )}
          <span>
            {title}
            {detail === undefined ? null : (
              <>
                {" "}
                <span className="ml-1.5 text-[0.9375rem] font-normal tracking-normal whitespace-nowrap text-muted-foreground lg:ml-2 lg:text-sm">
                  {detail}
                </span>
              </>
            )}
          </span>
        </h1>
        {hasSearch ? <SearchLink /> : null}
        {action}
      </header>
      <HeaderNotices hasFilter={hasFilter} hasConflicts={hasConflicts} />
    </>
  );
}
