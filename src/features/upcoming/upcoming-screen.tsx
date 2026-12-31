"use client";

import { useCallback } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { UPCOMING } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { useUndo } from "@/components/undo";
import { MaskedEmptyState, MaskedHint } from "@/features/todos/masked-hint";
import { TodoGroup, TodoList } from "@/features/todos/todo-list";
import type { RowMenu } from "@/features/todos/todo-row";
import { useFiltered } from "@/features/todos/use-filtered";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { useToday } from "@/lib/dates/use-today";
import type { LocalDb } from "@/lib/local-db/db";
import { readUpcoming } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";

import { groupUpcoming } from "./upcoming-groups";

const MENU: RowMenu = { title: "Changer le jour" };

/** The todos planned or due after today, day by day, then month by month. */
export function UpcomingScreen() {
  return (
    <>
      <PageHeader title={UPCOMING.label} />
      <UpcomingList />
    </>
  );
}

function UpcomingList() {
  const today = useToday();
  const todos = useLiveQuery(
    useCallback((db: LocalDb) => readUpcoming(db, today), [today]),
  );
  const { heldIds } = useUndo();
  const actions = useTodoActions(today);
  const { shown, spaceName, maskedCount, maskedName } = useFiltered(
    todos ?? [],
  );
  // Nothing for the moment it takes to read: no empty state that blinks.
  if (todos === undefined) return null;

  const groups = groupUpcoming(shown, today, heldIds);
  if (groups.length === 0) {
    return spaceName !== null && maskedCount > 0 ? (
      <MaskedEmptyState
        title={`Rien à venir en ${spaceName}`}
        count={maskedCount}
        spaceName={maskedName}
      />
    ) : (
      <EmptyState title="Rien à venir">
        Les todos prévus après aujourd’hui, et leurs échéances, s’affichent ici
        jour par jour.
      </EmptyState>
    );
  }
  return (
    <>
      <TodoList>
        {groups.map(({ key, isDay, title, items }) => (
          <TodoGroup
            key={key}
            title={title}
            isSticky
            items={items}
            today={today}
            impliedDay={isDay ? key : undefined}
            reminderDay={isDay ? key : undefined}
            month={isDay ? undefined : key}
            menu={MENU}
            actions={actions}
          />
        ))}
      </TodoList>
      <MaskedHint count={maskedCount} spaceName={maskedName} />
    </>
  );
}
