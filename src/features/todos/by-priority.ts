import type { PlacedTodo } from "@/lib/local-db/reads";
import { PRIORITIES } from "@/lib/model/schema";

const rankOf = ({ todo: { priority } }: PlacedTodo): number =>
  priority === null ? PRIORITIES.length : PRIORITIES.indexOf(priority);

/**
 * One group of a list: P0, P1, P2, then the rest. Todos of the same priority
 * keep the order they are given in.
 */
export const byPriority = (items: readonly PlacedTodo[]): PlacedTodo[] =>
  items.toSorted((a, b) => rankOf(a) - rankOf(b));
