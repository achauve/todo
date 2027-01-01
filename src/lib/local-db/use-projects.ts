"use client";

import type { Project, Space } from "@/lib/model/schema";

import { readProjects } from "./reads";
import { useLiveQuery } from "./use-live-query";

/**
 * Every project by identifier, deleted and archived ones included, as
 * `placeOf` needs them; `undefined` until the database has answered.
 */
export function useProjects(): ReadonlyMap<string, Project> | undefined {
  return useLiveQuery(readProjects);
}

/** Those a todo can be put in, by name: neither deleted nor archived. */
export const listProjects = (
  projects: ReadonlyMap<string, Project> | undefined,
): Project[] =>
  [...(projects?.values() ?? [])]
    .filter(({ deletedAt, archived }) => deletedAt === null && !archived)
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

/** Those of the space of the todo, then the others. */
export const ownSpaceFirst = (
  projects: readonly Project[],
  space: Space | null,
): Project[] =>
  projects.toSorted(
    (a, b) => Number(b.space === space) - Number(a.space === space),
  );
