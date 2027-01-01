"use client";

import type { ReactNode } from "react";

import { UpdateNotice } from "@/components/pwa/update-notice";

import { SearchLink } from "./search-link";
import { SpaceFilter } from "./space-filter";
import { SyncBanner, useShownSync } from "./sync-status";

/** What comes under the first line of a header. */
export function HeaderNotices({ hasFilter = true }: { hasFilter?: boolean }) {
  const { status } = useShownSync();
  return (
    <>
      <SyncBanner />
      <UpdateNotice isRequired={status === "outdated"} />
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
  hasFilter = true,
}: {
  title: string;
  /** Next to the title: the day, a number of todos. */
  detail?: ReactNode;
  /** Off where nothing depends on the space. */
  hasFilter?: boolean;
}) {
  return (
    <>
      <header className="flex min-h-11 items-center pt-[calc(0.375rem+env(safe-area-inset-top))] pr-1 pl-4 lg:h-14 lg:p-0">
        <h1 className="flex min-h-11 flex-1 items-center text-2xl font-bold tracking-tight lg:text-xl">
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
        <SearchLink />
      </header>
      <HeaderNotices hasFilter={hasFilter} />
    </>
  );
}
