"use client";

import { countConflicts } from "./conflicts";
import { useLiveQuery } from "./use-live-query";

/** How many conflicts wait to be sorted out, whatever the filter. */
export const useConflictCount = (): number => useLiveQuery(countConflicts) ?? 0;
