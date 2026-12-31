"use client";

import { ArrowLeft, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { UpdateNotice } from "@/components/pwa/update-notice";

import { cn } from "@/lib/utils";
import type { Project } from "@/lib/model/schema";

import { ConflictBanner } from "./conflict-banner";
import { PROJECTS, SEARCH_PAGE } from "./navigation";
import { SpaceFilter } from "./space-filter";
import { SpaceShape } from "./space-shape";
import { SyncBanner, useShownSync } from "./sync-status";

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
  const { status } = useShownSync();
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
        {hasSearch ? (
          <Link
            href={SEARCH_PAGE}
            className="flex size-11 flex-none items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:h-8 lg:w-60 lg:justify-start lg:gap-2 lg:border lg:border-input lg:px-2 lg:group-has-data-detail/shell:hidden lg:hover:bg-transparent"
          >
            <Search
              aria-hidden="true"
              className="size-5 flex-none stroke-[1.75] lg:size-4"
            />
            <span className="max-lg:sr-only">Rechercher</span>
          </Link>
        ) : null}
        {action}
      </header>
      <SyncBanner />
      <UpdateNotice isRequired={status === "outdated"} />
      {hasConflicts ? <ConflictBanner /> : null}
      {hasFilter ? <SpaceFilter className="mx-4 mt-1 mb-2 lg:hidden" /> : null}
    </>
  );
}
