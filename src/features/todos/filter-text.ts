import type { Filters } from "@/lib/filters";
import { PRIORITIES, type Space } from "@/lib/model/schema";

import type { Masked } from "./use-filtered";

const SPACE_NAMES: Record<Space, string> = { pro: "Pro", perso: "Perso" };
const OTHER: Record<Space, Space> = { pro: "perso", perso: "pro" };

/** The three together: every todo that has a priority, which is not « Tout ». */
const isAnyPriority = ({ priorities }: Filters) =>
  priorities.length === PRIORITIES.length;

/**
 * « Aucun P0 ni P1 en Perso », or « Rien en Perso »: how the title of a screen
 * that the filters empty starts. `state` comes before the space: « terminé ».
 */
export function nothingText(
  filters: Filters,
  state = "",
  nothing = "Rien",
): string {
  const { space, priorities } = filters;
  const none =
    priorities.length === 0
      ? nothing
      : isAnyPriority(filters)
        ? "Aucun todo avec priorité"
        : `Aucun ${priorities.join(" ni ")}`;
  return [none, state, space === "all" ? "" : `en ${SPACE_NAMES[space]}`]
    .filter((part) => part !== "")
    .join(" ");
}

/**
 * « 6 todos Perso masqués par le filtre, dont 2 en retard. » A single filter
 * names what it hides when one word is enough. `isSentence`: « 6 todos en Perso
 * sont masqués… », under a title.
 */
export function maskedText(
  { count, lateCount, filters }: Masked,
  { noun = "todo", isSentence = false } = {},
): string {
  const { space, priorities } = filters;
  const isBoth = space !== "all" && priorities.length > 0;
  const many = count > 1;
  const what = isBoth
    ? ""
    : space !== "all"
      ? `${isSentence ? " en" : ""} ${SPACE_NAMES[OTHER[space]]}`
      : isAnyPriority(filters)
        ? " sans priorité"
        : "";
  const verb = isSentence ? (many ? " sont" : " est") : "";
  const late = lateCount === 0 ? "" : `, dont ${lateCount} en retard`;
  return `${count} ${noun}${many ? "s" : ""}${what}${verb} masqué${many ? "s" : ""} par ${isBoth ? "les filtres" : "le filtre"}${late}.`;
}

/** What is left to do in a project: « 3 à faire », « 2 P0 ou P1 à faire ». */
export const leftText = (filters: Filters, count: number): string =>
  filters.priorities.length === 0
    ? `${count} à faire`
    : isAnyPriority(filters)
      ? `${count} avec priorité`
      : `${count} ${filters.priorities.join(" ou ")} à faire`;

/** The same for an archived project, where 0 is said too. */
export function stillLeftText(filters: Filters, count: number): string {
  const { priorities } = filters;
  if (count === 0)
    return `${nothingText({ ...filters, space: "all" })} à faire`;
  const todos = count > 1 ? "todos" : "todo";
  const what =
    priorities.length === 0
      ? todos
      : isAnyPriority(filters)
        ? `${todos} avec priorité`
        : priorities.join(" ou ");
  return `${count} ${what} encore à faire`;
}
