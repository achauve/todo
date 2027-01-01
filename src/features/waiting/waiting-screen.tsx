"use client";

import { Hourglass } from "lucide-react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { WAITING } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { MaskedEmptyState, MaskedHint } from "@/features/todos/masked-hint";
import { TodoGroup, TodoList } from "@/features/todos/todo-list";
import type { Mark } from "@/features/todos/todo-row";
import { useFiltered } from "@/features/todos/use-filtered";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { formatSince } from "@/lib/dates/format";
import { localToday, useToday } from "@/lib/dates/use-today";
import { readWaiting, type PlacedTodo } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";

/** The todos that depend on someone else, the oldest first. */
export function WaitingScreen() {
  return (
    <>
      <PageHeader title={WAITING.label} />
      <WaitingList />
    </>
  );
}

function WaitingList() {
  const today = useToday();
  const todos = useLiveQuery(readWaiting);
  const actions = useTodoActions(today);
  const { shown, spaceName, maskedCount, maskedName } = useFiltered(
    todos ?? [],
  );
  // Nothing for the moment it takes to read: no empty state that blinks.
  if (todos === undefined) return null;

  if (shown.length === 0) {
    return spaceName !== null && maskedCount > 0 ? (
      <MaskedEmptyState
        title={`Rien en attente en ${spaceName}`}
        count={maskedCount}
        spaceName={maskedName}
      />
    ) : (
      <EmptyState title="Rien en attente">
        Mettez un todo en attente depuis son détail quand il dépend de quelqu’un
        d’autre. Il quitte alors Aujourd’hui.
      </EmptyState>
    );
  }
  const mark = ({ todo }: PlacedTodo): Mark => ({
    icon: Hourglass,
    label: "En attente depuis",
    text: formatSince(localToday(new Date(todo.statusAt)), today),
  });
  return (
    <>
      <TodoList headings={["Projet", "Depuis", "Échéance"]}>
        <TodoGroup
          title="Du plus ancien au plus récent"
          count={shown.length}
          items={shown.toSorted(
            (a, b) =>
              a.todo.statusAt.localeCompare(b.todo.statusAt) ||
              a.todo.id.localeCompare(b.todo.id),
          )}
          today={today}
          actions={actions}
          mark={mark}
          menu={null}
          quick={{
            label: "Reprendre",
            isAlways: true,
            onSelect: actions.resume,
          }}
        />
      </TodoList>
      <MaskedHint count={maskedCount} spaceName={maskedName} />
    </>
  );
}
