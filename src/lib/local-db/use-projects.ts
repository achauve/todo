"use client";

import type { Project } from "@/lib/model/schema";

import { readProjects } from "./reads";
import { useLiveQuery } from "./use-live-query";

/**
 * Every project by identifier, deleted and archived ones included, as
 * `placeOf` needs them; `undefined` until the database has answered.
 */
export function useProjects(): ReadonlyMap<string, Project> | undefined {
  return useLiveQuery(readProjects);
}
