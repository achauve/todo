"use client";

import Link from "next/link";
import { useCallback } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { UPCOMING } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { useUndo } from "@/components/undo";
import {
  countOpen,
  firstUpcoming,
  groupDay,
} from "@/features/todos/day-groups";
import { MaskedHint } from "@/features/todos/masked-hint";
import { PostponeMenu } from "@/features/todos/postpone-menu";
import {
  FoldedTodoGroup,
  TodoGroup,
  TodoList,
} from "@/features/todos/todo-list";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { formatDay, relativeDay } from "@/lib/dates/format";
import { useToday } from "@/lib/dates/use-today";
import type { LocalDb } from "@/lib/local-db/db";
import { readDay, readUpcoming } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import type { CivilDate } from "@/lib/model/civil-date";
import { isInFilter, setSpaceFilter, useSpaceFilter } from "@/lib/space-filter";

/** The screen of the day. */
export function TodayScreen() {
  const today = useToday();
  return (
    <>
      <PageHeader title="Aujourd’hui" detail={formatDay(today, today)} />
      <Day today={today} />
    </>
  );
}

const SPACE_NAMES = { pro: "Pro", perso: "Perso" };
const todoCount = (count: number) => `${count} ${count > 1 ? "todos" : "todo"}`;

function Day({ today }: { today: CivilDate }) {
  const todos = useLiveQuery(
    useCallback((db: LocalDb) => readDay(db, today), [today]),
  );
  const filter = useSpaceFilter();
  const { heldIds } = useUndo();
  const actions = useTodoActions(today);
  // Nothing for the moment it takes to read: no empty state that blinks.
  if (todos === undefined) return null;

  const {
    late,
    today: planned,
    done,
  } = groupDay(
    todos.filter(({ space }) => isInFilter(filter, space)),
    today,
    heldIds,
  );
  const maskedCount = countOpen(
    todos.filter(({ space }) => !isInFilter(filter, space)),
  );
  const maskedSpace = SPACE_NAMES[filter === "pro" ? "perso" : "pro"];
  const isEmpty = late.length + planned.length === 0;
  const isMaskedEmpty = isEmpty && done.length === 0 && maskedCount > 0;
  const row = { today, impliedDay: today, actions };
  const lateOpen = late.filter(({ todo }) => todo.status !== "done");

  return (
    <>
      {!isEmpty ? null : isMaskedEmpty && filter !== "all" ? (
        <EmptyState
          title={`Rien en ${SPACE_NAMES[filter]} aujourd’hui`}
          action={
            <Button variant="outline" onClick={() => setSpaceFilter("all")}>
              Tout afficher
            </Button>
          }
        >
          {todoCount(maskedCount)} en {maskedSpace}{" "}
          {maskedCount > 1 ? "sont masqués" : "est masqué"} par le filtre.
        </EmptyState>
      ) : done.length > 0 ? (
        <EmptyState title="Tout est fait" isComplete>
          {todoCount(done.length)} {done.length > 1 ? "terminés" : "terminé"}{" "}
          aujourd’hui.
        </EmptyState>
      ) : (
        <NothingPlanned today={today} />
      )}
      <TodoList hasHeadings={!isEmpty}>
        {late.length === 0 ? null : (
          <TodoGroup
            {...row}
            title="En retard"
            count={lateOpen.length}
            isLate
            hasQuickPostpone
            items={late}
            action={
              lateOpen.length === 0 ? null : (
                <PostponeMenu
                  title={
                    lateOpen.length === 1
                      ? "Reporter le todo en retard"
                      : `Reporter les ${lateOpen.length} todos en retard`
                  }
                  detail="Leur échéance ne change pas."
                  today={today}
                  plannedOn={
                    lateOpen.find(({ todo }) => todo.plannedOn !== null)?.todo
                      .plannedOn ?? null
                  }
                  onPostpone={(date) =>
                    actions.postpone(
                      lateOpen.map(({ todo }) => todo),
                      date,
                    )
                  }
                  triggerClassName="min-h-11 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:bg-accent data-popup-open:bg-accent lg:min-h-7 lg:px-2 lg:text-[0.8125rem]"
                >
                  Tout reporter
                </PostponeMenu>
              )
            }
          />
        )}
        {planned.length === 0 ? null : (
          <TodoGroup
            {...row}
            title="Aujourd’hui"
            count={countOpen(planned)}
            items={planned}
          />
        )}
        {done.length === 0 ? null : (
          <FoldedTodoGroup {...row} title="Faits aujourd’hui" items={done} />
        )}
      </TodoList>
      {isMaskedEmpty ? null : (
        <MaskedHint count={maskedCount} spaceName={maskedSpace} />
      )}
    </>
  );
}

/** Nothing for the day: what comes next, as the filter shows it. */
function NothingPlanned({ today }: { today: CivilDate }) {
  const upcoming = useLiveQuery(
    useCallback((db: LocalDb) => readUpcoming(db, today), [today]),
  );
  const filter = useSpaceFilter();
  if (upcoming === undefined) return null;

  const next = firstUpcoming(
    upcoming.filter(({ space }) => isInFilter(filter, space)),
    today,
  );
  if (next === undefined) {
    return (
      <EmptyState title="Rien de prévu aujourd’hui">
        Les todos prévus aujourd’hui et les échéances du jour s’afficheront ici.
      </EmptyState>
    );
  }
  const day = relativeDay(next.date, today) ?? formatDay(next.date, today);
  return (
    <EmptyState
      title="Rien de prévu aujourd’hui"
      action={
        <Link
          href={UPCOMING.href}
          className={buttonVariants({ variant: "outline" })}
        >
          Voir {UPCOMING.label}
        </Link>
      }
    >
      Prochain todo : {day},{" "}
      <span className="wrap-anywhere">« {next.item.todo.title} »</span>.
    </EmptyState>
  );
}
