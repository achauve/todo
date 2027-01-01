"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import { useToday } from "@/lib/dates/use-today";
import type { LocalDb } from "@/lib/local-db/db";
import { readCounted, type PlacedTodo } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import { isInFilter, useSpaceFilter } from "@/lib/space-filter";

import { INBOX, TODAY, WAITING, type Screen } from "./navigation";

/** By address of the screen. */
const ScreenCounts = createContext<ReadonlyMap<string, number>>(new Map());

/** Counts once for the sidebar, the tabs and the menu « Plus ». */
export function ScreenCountsProvider({ children }: { children: ReactNode }) {
  const today = useToday();
  const counted = useLiveQuery(
    useCallback((db: LocalDb) => readCounted(db, today), [today]),
  );
  const filter = useSpaceFilter();
  const counts = useMemo(() => {
    if (counted === undefined) return new Map<string, number>();
    const count = (todos: PlacedTodo[]) =>
      todos.filter(({ space }) => isInFilter(filter, space)).length;
    return new Map([
      [TODAY.href, count(counted.today)],
      [INBOX.href, count(counted.inbox)],
      [WAITING.href, count(counted.waiting)],
    ]);
  }, [counted, filter]);
  return <ScreenCounts value={counts}>{children}</ScreenCounts>;
}

/** How many todos a screen has, as the filter shows it: nothing for 0. */
export function ScreenCount({
  screen,
  className,
}: {
  screen: Screen;
  className: string;
}) {
  const count = useContext(ScreenCounts).get(screen.href) ?? 0;
  if (count === 0) return null;
  return (
    <>
      {/* For the name of the link: « Boîte 4 todos ». */}{" "}
      <span className={className}>
        {count} <span className="sr-only">{count > 1 ? "todos" : "todo"}</span>
      </span>
    </>
  );
}
