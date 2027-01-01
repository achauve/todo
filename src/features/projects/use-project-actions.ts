"use client";

import { useMemo } from "react";

import { useUndo } from "@/components/undo";
import { getLocalDb } from "@/lib/local-db/db";
import {
  deleteProject,
  restoreProject,
  updateProject,
} from "@/lib/local-db/gestures";
import type { Project } from "@/lib/model/schema";

export interface ProjectActions {
  change: (
    project: Project,
    changes: Partial<Pick<Project, "name" | "space">>,
  ) => void;
  setArchived: (project: Project, archived: boolean) => void;
  remove: (project: Project) => void;
}

/** What is done to a project. Said, and undone, but for its name. */
export function useProjectActions(): ProjectActions {
  const { showUndo } = useUndo();
  return useMemo(() => {
    const run = (gesture: () => Promise<void>) =>
      void gesture().catch((error: unknown) =>
        console.error("The gesture was not written", error),
      );
    return {
      change: ({ id }, changes) =>
        run(async () => {
          await updateProject(getLocalDb(), id, changes);
        }),
      setArchived: ({ id, name }, archived) =>
        run(async () => {
          const db = getLocalDb();
          if (!(await updateProject(db, id, { archived }))) return;
          showUndo({
            text: `${name} ${archived ? "est archivé" : "n’est plus archivé"}`,
            undo: () => updateProject(db, id, { archived: !archived }),
          });
        }),
      remove: ({ id, name }) =>
        run(async () => {
          const db = getLocalDb();
          if (!(await deleteProject(db, id))) return;
          showUndo({
            text: `${name} est supprimé`,
            undo: () => restoreProject(db, id),
          });
        }),
    };
  }, [showUndo]);
}
