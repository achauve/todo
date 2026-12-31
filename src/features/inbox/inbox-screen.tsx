"use client";

import { Inbox } from "lucide-react";
import { useCallback, useMemo } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";
import { useUndo } from "@/components/undo";
import { countOpen } from "@/features/todos/day-groups";
import { MaskedEmptyState, MaskedHint } from "@/features/todos/masked-hint";
import { TodoGroup, TodoList } from "@/features/todos/todo-list";
import type { Mark } from "@/features/todos/todo-row";
import { useFiltered } from "@/features/todos/use-filtered";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { formatPastDay } from "@/lib/dates/format";
import { useToday } from "@/lib/dates/use-today";
import type { LocalDb } from "@/lib/local-db/db";
import { readInbox, type PlacedTodo } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import { listProjects, useProjects } from "@/lib/local-db/use-projects";

import { groupByWeek, notedOn } from "./week-groups";

/** The open todos without a date nor a project, until they get one. */
export function InboxScreen() {
  return (
    <>
      <PageHeader title="Boîte de réception" />
      <InboxList />
    </>
  );
}

function InboxList() {
  const today = useToday();
  const todos = useLiveQuery(
    useCallback((db: LocalDb) => readInbox(db, today), [today]),
  );
  const projects = useProjects();
  const { heldIds } = useUndo();
  const actions = useTodoActions(today);
  const menu = useMemo(
    () => ({ title: "Prévoir", projects: listProjects(projects) }),
    [projects],
  );
  const { shown, spaceName, maskedCount, maskedName } = useFiltered(
    todos ?? [],
  );
  // Nothing for the moment it takes to read: no empty state that blinks.
  if (todos === undefined) return null;

  const groups = groupByWeek(shown, today, heldIds);
  if (groups.length === 0) {
    return spaceName !== null && maskedCount > 0 ? (
      <MaskedEmptyState
        title={`Rien en ${spaceName} dans la boîte`}
        count={maskedCount}
        spaceName={maskedName}
      />
    ) : (
      <EmptyState title="La boîte est vide" isComplete>
        Chaque todo a une date ou un projet. Un todo ajouté sans l’un ni l’autre
        arrive ici.
      </EmptyState>
    );
  }
  const mark = (item: PlacedTodo): Mark => ({
    icon: Inbox,
    label: "Noté",
    text: formatPastDay(notedOn(item), today),
  });
  return (
    <>
      <TodoList headings={["", "Noté", ""]}>
        {groups.map(({ title, items }) => (
          <TodoGroup
            key={title}
            title={title}
            count={countOpen(items)}
            items={items}
            today={today}
            actions={actions}
            mark={mark}
            menu={menu}
            quick={{
              label: "Aujourd’hui",
              onSelect: ({ todo }) => actions.postpone([todo], today),
            }}
          />
        ))}
      </TodoList>
      <MaskedHint count={maskedCount} spaceName={maskedName} />
    </>
  );
}
