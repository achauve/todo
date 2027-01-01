import type { Project, Todo } from "./schema";

/**
 * Whether a row is a version set aside by a conflict. Until the person sorts
 * it out, it shows in the screen of the conflicts and nowhere else.
 */
export const isSetAside = ({
  conflictKind,
}: Pick<Todo | Project, "conflictKind">): boolean => conflictKind === "edit";
