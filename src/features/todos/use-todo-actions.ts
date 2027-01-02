"use client";

import { useMemo } from "react";

import { useUndo } from "@/components/undo";
import { getLocalDb } from "@/lib/local-db/db";
import {
  deleteTodo,
  planTodos,
  restoreTodo,
  rewriteNote,
  setTodoStatus,
  updateTodo,
  type PlaceChoice,
} from "@/lib/local-db/gestures";
import type { Filtered } from "@/lib/filters";
import type { PlacedTodo } from "@/lib/local-db/reads";
import { saveTypedText } from "@/lib/local-db/typed-texts";
import type { TextField } from "@/lib/local-db/typed-texts-store";
import { formatDay } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";
import type {
  Priority,
  Project,
  Space,
  Todo,
  TodoStatus,
} from "@/lib/model/schema";
import { setTask } from "@/lib/note-tasks";

import { postponedText } from "./postpone";
import { hiddenText, hidingOnScreen } from "./screen-filters";
import { screenOf } from "./screen-of";

export interface TodoActions {
  setDone: (todo: Todo, isDone: boolean) => void;
  setStatus: (todo: Todo, status: TodoStatus) => void;
  /** Back to do, for a waiting or a done todo: says where to find it. */
  resume: (item: PlacedTodo) => void;
  /** Changes « Prévu le », never the due date. `null` removes it. */
  postpone: (todos: readonly Todo[], date: CivilDate | null) => void;
  /** Changes the due date. `null` removes it. */
  setDue: (todo: Todo, date: CivilDate | null) => void;
  /** `null` removes it. */
  setPriority: (item: PlacedTodo, priority: Priority | null) => void;
  /** The todo takes the space of its project, and keeps it without one. */
  moveToProject: (item: PlacedTodo, project: Project | null) => void;
  /** Out of its project, which is in the other space. */
  moveToSpace: (item: PlacedTodo, space: Space) => void;
  /**
   * A text, saved as it is typed: nothing is said, nor undone. Gives what is
   * stored then, null when it could not be written.
   */
  saveText: (
    todo: Todo,
    field: TextField,
    text: string,
  ) => Promise<string | null>;
  /** Ticks a box of the note, or unticks it, which takes no « Annuler ». */
  setTask: (
    todo: Todo,
    seen: string,
    position: number,
    isDone: boolean,
  ) => void;
  remove: (todo: Todo) => void;
}

const statusText = ({ title }: Todo, status: TodoStatus): string =>
  status === "waiting"
    ? "Mis en attente, à retrouver dans En attente"
    : `${status === "done" ? "Fait" : "À faire"} : ${title}`;

/**
 * « , masqué par le filtre », for a todo that a change takes out of the list:
 * its detail stays open over a list where it no longer is.
 */
const leavingText = (before: PlacedTodo, after: Filtered): string =>
  hidingOnScreen(before).length === 0 ? hiddenText(hidingOnScreen(after)) : "";

/** The gestures of the rows and of the detail. Each one is said, and can be undone. */
export function useTodoActions(today: CivilDate): TodoActions {
  const { showUndo } = useUndo();
  return useMemo(() => {
    const run = (gesture: () => Promise<void>) =>
      void gesture().catch((error: unknown) =>
        console.error("The gesture was not written", error),
      );
    const setStatus = (todo: Todo, status: TodoStatus) =>
      run(async () => {
        const db = getLocalDb();
        if (!(await setTodoStatus(db, todo.id, status))) return;
        showUndo({
          text: statusText(todo, status),
          undo: () => setTodoStatus(db, todo.id, todo.status),
          heldId: status === "done" ? todo.id : undefined,
        });
      });
    const move = (
      item: PlacedTodo,
      place: PlaceChoice,
      next: Space,
      text: string,
    ) =>
      run(async () => {
        const db = getLocalDb();
        const { todo, space, project } = item;
        const before: PlaceChoice | null =
          project !== null
            ? { projectId: project.id }
            : space !== null
              ? { space }
              : null;
        if (!(await updateTodo(db, todo.id, { place })) || before === null) {
          return;
        }
        showUndo({
          text: `${text}${leavingText(item, { todo, space: next })}`,
          undo: () => updateTodo(db, todo.id, { place: before }),
        });
      });
    return {
      setStatus,
      setDone: (todo, isDone) => setStatus(todo, isDone ? "done" : "open"),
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
      setDue: (todo, date) =>
        run(async () => {
          const db = getLocalDb();
          if (!(await updateTodo(db, todo.id, { dueOn: date }))) return;
          showUndo({
            text:
              date === null
                ? "Échéance retirée"
                : `Échéance ${formatDay(date, today)}`,
            undo: () => updateTodo(db, todo.id, { dueOn: todo.dueOn }),
          });
        }),
      setPriority: (item, priority) =>
        run(async () => {
          const db = getLocalDb();
          const { todo, space } = item;
          if (!(await updateTodo(db, todo.id, { priority }))) return;
          const leaving = leavingText(item, { todo: { priority }, space });
          const text =
            priority === null
              ? "Priorité retirée"
              : `${leaving === "" ? "Priorité" : "Passé en"} ${priority}`;
          showUndo({
            text: `${text}${leaving}`,
            undo: () => updateTodo(db, todo.id, { priority: todo.priority }),
          });
        }),
      moveToProject: (item, project) => {
        if (project !== null) {
          move(
            item,
            { projectId: project.id },
            project.space,
            `Rangé dans ${project.name}`,
          );
        } else if (item.space !== null && item.project !== null) {
          move(
            item,
            { space: item.space },
            item.space,
            `Sorti de ${item.project.name}`,
          );
        }
      },
      moveToSpace: (item, space) => {
        const from =
          item.project === null ? "" : ` et sorti de ${item.project.name}`;
        const name = space === "pro" ? "Pro" : "Perso";
        move(item, { space }, space, `Passé en ${name}${from}`);
      },
      saveText: (todo, field, text) =>
        saveTypedText(getLocalDb(), todo.id, field, text).then(
          (stored) => stored ?? "",
          (error: unknown) => {
            console.error("The gesture was not written", error);
            return null;
          },
        ),
      setTask: (todo, seen, position, isDone) =>
        run(async () => {
          await rewriteNote(getLocalDb(), todo.id, (note) =>
            setTask(note, seen, position, isDone),
          );
        }),
      remove: (todo) =>
        run(async () => {
          const db = getLocalDb();
          if (!(await deleteTodo(db, todo.id))) return;
          showUndo({
            text: `Supprimé : ${todo.title}`,
            undo: () => restoreTodo(db, todo.id),
          });
        }),
    };
  }, [showUndo, today]);
}
