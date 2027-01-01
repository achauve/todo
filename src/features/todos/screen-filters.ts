import { PROJECTS } from "@/components/app-shell/navigation";
import {
  hidingFilters,
  readFilters,
  type Filtered,
  type Filters,
} from "@/lib/filters";

import { inProject } from "./use-filtered";

/**
 * The filters of the screen in sight that hide a todo: none when it shows.
 * Outside of a render, as for a gesture.
 */
export function hidingOnScreen(item: Filtered): readonly (keyof Filters)[] {
  const { pathname, search } = window.location;
  const isInProject =
    pathname === PROJECTS.href && new URLSearchParams(search).has("id");
  const filters = readFilters();
  return hidingFilters(isInProject ? inProject(filters) : filters, item);
}

/** The end of a message: « , masqué par le filtre ». */
export const hiddenText = ({ length }: readonly (keyof Filters)[]): string =>
  length === 0
    ? ""
    : `, masqué par ${length > 1 ? "les filtres" : "le filtre"}`;
