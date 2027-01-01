"use client";

import { useMemo } from "react";

import { useUndo } from "@/components/undo";
import { getLocalDb } from "@/lib/local-db/db";
import { planTodos, setTodoStatus, updateTodo } from "@/lib/local-db/gestures";
import type { PlacedTodo } from "@/lib/local-db/reads";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Project, Todo } from "@/lib/model/schema";

import { postponedText } from "./postpone";
import { screenOf } from "./screen-of";

export interface TodoActions {
  setDone: (todo: Todo, isDone: boolean) => void;
  /** Back to do, for a waiting or a done todo: says where to find it. */
  resume: (item: PlacedTodo) => void;
  /** Changes « Prévu le », never the due date. `null` removes it. */
  postpone: (todos: readonly Todo[], date: CivilDate | null) => void;
  /** For a todo that has no project: it takes the space of this one. */
  moveToProject: (item: PlacedTodo, project: Project) => void;
}

/** The gestures of the rows. Each one is said, and can be undone. */
export function useTodoActions(today: CivilDate): TodoActions {
  const { showUndo } = useUndo();
  return useMemo(() => {
    const run = (gesture: () => Promise<void>) =>
      void gesture().catch((error: unknown) =>
        console.error("The gesture was not written", error),
      );
    return {
      setDone: (todo, isDone) =>
        run(async () => {
          const db = getLocalDb();
          const status = isDone ? "done" : "open";
          if (!(await setTodoStatus(db, todo.id, status))) return;
          showUndo({
            text: `${isDone ? "Fait" : "À faire"} : ${todo.title}`,
            undo: () => setTodoStatus(db, todo.id, todo.status),
            heldId: isDone ? todo.id : undefined,
          });
        }),
      resume: (item) =>
        run(async () => {
          const db = getLocalDb();
          const { id, status } = item.todo;
          if (!(await setTodoStatus(db, id, "open"))) return;
          const screen = screenOf(item, today);
          showUndo({
            text:
              status === "done"
                ? `Remis à faire${screen ? `, dans ${screen}` : ""}`
                : `Repris${screen ? `, à retrouver dans ${screen}` : ""}`,
            undo: () => setTodoStatus(db, id, status),
          });
        }),
      postpone: (todos, date) =>
        run(async () => {
          const db = getLocalDb();
          const before = await planTodos(
            db,
            todos.map(({ id }) => ({ id, plannedOn: date })),
          );
          if (before.length === 0) return;
          showUndo({
            text: postponedText(before, date, today),
            undo: () => planTodos(db, before),
          });
        }),
      moveToProject: ({ todo, space }, project) =>
        run(async () => {
          const db = getLocalDb();
          const place = { projectId: project.id };
          if (!(await updateTodo(db, todo.id, { place })) || space === null) {
            return;
          }
          showUndo({
            text: `Rangé dans ${project.name}`,
            undo: () => updateTodo(db, todo.id, { place: { space } }),
          });
        }),
    };
  }, [showUndo, today]);
}
