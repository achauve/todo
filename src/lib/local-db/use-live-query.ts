"use client";

import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

import { getLocalDb, type LocalDb } from "./db";

/**
 * What a query of the local database gives, live in every tab; `undefined`
 * until it has answered (and in the prerender, which has no database). `query`
 * must be the same function from one render to the next.
 *
 * A database that cannot be read ends in the error page (src/app/error.tsx):
 * there is nothing to show without it.
 *
 * Next.js keeps the pages it left, hidden, with their state: the last value is
 * there at once when the page shows again. `dropWhenHidden` forgets it, for
 * what must never be acted on once old.
 */
export function useLiveQuery<Value>(
  query: (db: LocalDb) => Promise<Value>,
  { dropWhenHidden = false }: { dropWhenHidden?: boolean } = {},
): Value | undefined {
  const [value, setValue] = useState<Value>();
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  useEffect(() => {
    const subscription = liveQuery(() => query(getLocalDb())).subscribe(
      (next) => setValue(() => next),
      (error: unknown) => setFailure({ error }),
    );
    return () => {
      subscription.unsubscribe();
      if (dropWhenHidden) setValue(undefined);
    };
  }, [query, dropWhenHidden]);
  if (failure !== null) throw failure.error;
  return value;
}
