"use client";

import { Search } from "lucide-react";
import Link from "next/link";

import { Kbd } from "@/components/kbd";

import { SEARCH_PAGE } from "./navigation";

let isOpenedFromApp = false;

/** Whether going back from the search stays in the application. */
export const canLeaveSearchByGoingBack = () => isOpenedFromApp;

/** As the link does, from the keyboard. */
export function openSearchFromApp(router: {
  push: (href: string) => void;
}): void {
  isOpenedFromApp = true;
  router.push(SEARCH_PAGE);
}

/** The way to the search, in the header of every screen. */
export function SearchLink() {
  return (
    <Link
      href={SEARCH_PAGE}
      aria-keyshortcuts="/"
      onClick={(event) => {
        // Opened in another tab, it has no screen behind it.
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey) {
          isOpenedFromApp = true;
        }
      }}
      className="flex size-11 flex-none items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:h-8 lg:w-[clamp(15rem,18.75vw,24rem)] lg:justify-start lg:gap-2 lg:border lg:border-input lg:px-2 lg:hover:bg-transparent lg:max-huge:group-has-data-detail/shell:hidden"
    >
      <Search
        aria-hidden="true"
        className="size-5 flex-none stroke-[1.75] lg:size-4"
      />
      <span className="max-lg:sr-only">Rechercher</span>
      <Kbd aria-hidden="true" className="ml-auto max-lg:hidden">
        /
      </Kbd>
    </Link>
  );
}
