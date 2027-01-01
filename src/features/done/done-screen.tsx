"use client";

import { CircleCheck } from "lucide-react";
import { useRef } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { DONE } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { MaskedEmptyState, MaskedHint } from "@/features/todos/masked-hint";
import { TodoGroup, TodoList } from "@/features/todos/todo-list";
import { useFiltered } from "@/features/todos/use-filtered";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { formatDay } from "@/lib/dates/format";
import { useToday } from "@/lib/dates/use-today";
import { readDone, type PlacedTodo } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";

import { doneDay, groupDone, sortDone } from "./done-groups";
import { OlderButton, useFirstOnes } from "./older-button";

/** What is done, the latest first. */
export function DoneScreen() {
  return (
    <>
      <PageHeader title={DONE.label} />
      <DoneList />
    </>
  );
}

const countAll = (todos: readonly PlacedTodo[]) => todos.length;

/** Its month is in the title of its group. */
const doneMark = (item: PlacedTodo) => {
  const day = doneDay(item);
  return {
    icon: CircleCheck,
    label: "Fait",
    text: formatDay(day, day, "compact"),
  };
};

function DoneList() {
  const today = useToday();
  const todos = useLiveQuery(readDone);
  const actions = useTodoActions(today);
  const list = useRef<HTMLDivElement>(null);
  const { shown, spaceName, maskedCount, maskedName } = useFiltered(
    todos ?? [],
    countAll,
  );
  const sorted = sortDone(shown);
  const { first, hasMore, showMore } = useFirstOnes(sorted);
  // Nothing for the moment it takes to read: no empty state that blinks.
  if (todos === undefined) return null;

  if (shown.length === 0) {
    return spaceName !== null && maskedCount > 0 ? (
      <MaskedEmptyState
        title={`Rien de terminé en ${spaceName}`}
        count={maskedCount}
        spaceName={maskedName}
      />
    ) : (
      <EmptyState title="Rien de terminé">
        Les todos cochés se retrouvent ici, du plus récent au plus ancien.
      </EmptyState>
    );
  }
  return (
    <div ref={list}>
      <TodoList headings={["Projet", "Fait", ""]}>
        {groupDone(sorted, today, first.length).map((group) => (
          <TodoGroup
            key={group.key}
            title={group.title}
            count={group.count}
            isSticky
            isHistory
            items={group.items}
            today={today}
            actions={actions}
            mark={group.isDay ? undefined : doneMark}
          />
        ))}
      </TodoList>
      {hasMore ? <OlderButton list={list} onShow={showMore} /> : null}
      <MaskedHint count={maskedCount} spaceName={maskedName} />
    </div>
  );
}
