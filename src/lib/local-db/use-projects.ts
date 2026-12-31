"use client";

import type { Project } from "@/lib/model/schema";

import type { LocalDb } from "./db";
import { useLiveQuery } from "./use-live-query";

const readProjects = async (db: LocalDb): Promise<Map<string, Project>> =>
  new Map(
    (await db.projects.toArray()).map((project) => [project.id, project]),
  );

/**
 * Every project by identifier, deleted and archived ones included, as
 * `placeOf` needs them; `undefined` until the database has answered.
 */
export function useProjects(): ReadonlyMap<string, Project> | undefined {
  return useLiveQuery(readProjects);
}
