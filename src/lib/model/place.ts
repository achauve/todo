import type { Project, Space, Todo } from "./schema";

export interface Place {
  /** Null only when the project has not reached this device. */
  space: Space | null;
  /** The project, unless it is deleted. */
  project: Project | null;
}

/**
 * Where a todo is. In a project, its space is the one of the project: nothing
 * else holds it, so the two never disagree. A todo whose project was deleted
 * has no project any more and stays in the space of that project.
 *
 * `projects` holds every project by identifier, deleted ones included.
 */
export function placeOf(
  todo: Pick<Todo, "space" | "projectId">,
  projects: ReadonlyMap<string, Project>,
): Place {
  if (todo.projectId === null) return { space: todo.space, project: null };
  const project = projects.get(todo.projectId);
  if (project === undefined) return { space: null, project: null };
  return {
    space: project.space,
    project: project.deletedAt === null ? project : null,
  };
}
