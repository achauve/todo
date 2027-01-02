/**
 * What the screens do to the todos and the projects. Each gesture writes the
 * local database at once, offline or not, and is sent by the sync.
 *
 * Reading stays on the screens (`useLiveQuery`, `liveQuery`).
 */
import type { CivilDate } from "@/lib/model/civil-date";
import type {
  Priority,
  Project,
  Space,
  Todo,
  TodoStatus,
} from "@/lib/model/schema";

import type { LocalDb } from "./db";
import { write, type WriteOptions } from "./write";

/** Where a todo is put: in a project, or in a space without a project. */
export type PlaceChoice = { projectId: string } | { space: Space };

const placeColumns = (place: PlaceChoice) =>
  "projectId" in place
    ? { space: null, projectId: place.projectId }
    : { space: place.space, projectId: null };

/** An empty note is no note. */
export const noteColumn = (note: string | null | undefined) =>
  note === undefined ? {} : { note: note === "" ? null : note };

export interface NewTodo {
  title: string;
  place: PlaceChoice;
  note?: string | null;
  plannedOn?: CivilDate | null;
  dueOn?: CivilDate | null;
  priority?: Priority | null;
}

/**
 * Notes a todo, open, and returns its identifier: a new one unless `id` is
 * given.
 */
export function createTodo(
  db: LocalDb,
  {
    title,
    place,
    note = null,
    plannedOn = null,
    dueOn = null,
    priority = null,
  }: NewTodo,
  { id, ...options }: WriteOptions & { id?: string } = {},
): Promise<string> {
  return write(
    db,
    (tx) =>
      tx.create(
        "todos",
        {
          title,
          note: null,
          ...noteColumn(note),
          ...placeColumns(place),
          plannedOn,
          dueOn,
          priority,
          status: "open",
          notedAt: tx.now,
        },
        id,
      ),
    options,
  );
}

/**
 * Changes what is given of a todo, and nothing else. Returns false when
 * nothing changes.
 */
export function updateTodo(
  db: LocalDb,
  id: string,
  { place, note, ...changes }: Partial<NewTodo>,
  options?: WriteOptions,
): Promise<boolean> {
  return write(
    db,
    (tx) =>
      tx.update("todos", id, {
        ...changes,
        ...noteColumn(note),
        ...(place && placeColumns(place)),
      }),
    options,
  );
}

/**
 * Changes the note from what it is now, which may not be on the screen yet.
 * Null changes nothing.
 */
export function rewriteNote(
  db: LocalDb,
  id: string,
  rewrite: (note: string) => string | null,
  options?: WriteOptions,
): Promise<boolean> {
  return write(
    db,
    async (tx) => {
      const note = rewrite((await tx.get("todos", id))?.note ?? "");
      return note !== null && tx.update("todos", id, noteColumn(note));
    },
    options,
  );
}

/** Opens, puts on hold or finishes a todo, now. */
export function setTodoStatus(
  db: LocalDb,
  id: string,
  status: TodoStatus,
  options?: WriteOptions,
): Promise<boolean> {
  return write(db, (tx) => tx.update("todos", id, { status }), options);
}

export function deleteTodo(
  db: LocalDb,
  id: Todo["id"],
  options?: WriteOptions,
): Promise<boolean> {
  return write(db, (tx) => tx.remove("todos", id), options);
}

/** « Annuler » after a deletion. */
export function restoreTodo(
  db: LocalDb,
  id: Todo["id"],
  options?: WriteOptions,
): Promise<boolean> {
  return write(
    db,
    (tx) => tx.update("todos", id, { deletedAt: null }),
    options,
  );
}

export function createProject(
  db: LocalDb,
  { name, space }: Pick<Project, "name" | "space">,
  options?: WriteOptions,
): Promise<string> {
  return write(
    db,
    (tx) => tx.create("projects", { name, space, archived: false }),
    options,
  );
}

/** Renames, moves to the other space (its todos follow) or archives. */
export function updateProject(
  db: LocalDb,
  id: Project["id"],
  changes: Partial<Pick<Project, "name" | "space" | "archived">>,
  options?: WriteOptions,
): Promise<boolean> {
  return write(db, (tx) => tx.update("projects", id, changes), options);
}

/** Its todos stay, without a project, in the space it had (`placeOf`). */
export function deleteProject(
  db: LocalDb,
  id: Project["id"],
  options?: WriteOptions,
): Promise<boolean> {
  return write(db, (tx) => tx.remove("projects", id), options);
}

export function restoreProject(
  db: LocalDb,
  id: Project["id"],
  options?: WriteOptions,
): Promise<boolean> {
  return write(
    db,
    (tx) => tx.update("projects", id, { deletedAt: null }),
    options,
  );
}

/**
 * Changes « Prévu le » of several todos in one gesture. Returns those that
 * really changed, with the day they had: given back, they undo it.
 */
export function planTodos(
  db: LocalDb,
  plans: readonly Pick<Todo, "id" | "plannedOn">[],
  options?: WriteOptions,
): Promise<Pick<Todo, "id" | "plannedOn">[]> {
  return write(
    db,
    async (tx) => {
      const before: Pick<Todo, "id" | "plannedOn">[] = [];
      for (const { id, plannedOn } of plans) {
        const todo = await tx.get("todos", id);
        if (await tx.update("todos", id, { plannedOn })) {
          before.push({ id, plannedOn: todo!.plannedOn });
        }
      }
      return before;
    },
    options,
  );
}
