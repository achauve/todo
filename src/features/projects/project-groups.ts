import { byPriority } from "@/features/todos/by-priority";
import type { PlacedTodo } from "@/lib/local-db/reads";

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** After every date. */
const NO_DATE = "9999-99-99";

export interface ProjectGroups {
  open: PlacedTodo[];
  waiting: PlacedTodo[];
  done: PlacedTodo[];
}

/**
 * Each group by priority, then: to do, by day planned; on hold, the oldest
 * first; done, the last first. A todo in `heldIds` was just ticked, and does
 * not leave for the end at once.
 */
export function groupProject(
  todos: readonly PlacedTodo[],
  heldIds: ReadonlySet<string>,
): ProjectGroups {
  const isHeld = ({ todo }: PlacedTodo) =>
    todo.status === "done" && heldIds.has(todo.id);
  const having = (status: PlacedTodo["todo"]["status"]) =>
    todos.filter((item) => item.todo.status === status && !isHeld(item));
  return {
    open: byPriority(
      [...having("open"), ...todos.filter(isHeld)].sort(
        ({ todo: a }, { todo: b }) =>
          compare(a.plannedOn ?? NO_DATE, b.plannedOn ?? NO_DATE) ||
          compare(a.dueOn ?? NO_DATE, b.dueOn ?? NO_DATE) ||
          compare(a.notedAt, b.notedAt) ||
          compare(a.id, b.id),
      ),
    ),
    waiting: byPriority(
      having("waiting").sort((a, b) =>
        compare(a.todo.statusAt, b.todo.statusAt),
      ),
    ),
    done: byPriority(
      having("done").sort((a, b) => compare(b.todo.statusAt, a.todo.statusAt)),
    ),
  };
}
