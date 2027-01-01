"use client";

import { CircleCheck, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { TODAY } from "@/components/app-shell/navigation";
import { HeaderNotices } from "@/components/app-shell/page-header";
import { canLeaveSearchByGoingBack } from "@/components/app-shell/search-link";
import { Button } from "@/components/ui/button";
import { useUndo } from "@/components/undo";
import { useOpenCapture } from "@/features/capture/capture-context";
import { doneDay } from "@/features/done/done-groups";
import { OlderButton, useFirstOnes } from "@/features/done/older-button";
import { MaskedEmptyState, MaskedHint } from "@/features/todos/masked-hint";
import { isTodoOpen } from "@/features/todos/open-todo";
import { TodoGroup, TodoList } from "@/features/todos/todo-list";
import { WITHOUT_DETAIL } from "@/features/todos/todo-row";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { formatPastDay } from "@/lib/dates/format";
import { useToday } from "@/lib/dates/use-today";
import { readAll, type PlacedTodo } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import { isInFilter, useSpaceFilter } from "@/lib/space-filter";

import { findTodos, indexTodos, type FoundTodo } from "./find-todos";

/** Finds a todo by its title or its note, at each letter, offline too. */
export function SearchScreen() {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const close = useCallback(() => {
    setQuery("");
    if (canLeaveSearchByGoingBack()) router.back();
    else router.replace(TODAY.href);
  }, [router]);

  // Each time the screen shows: Next.js keeps it, hidden, when it is left. A
  // layout effect: what is typed right after « / » goes in the field.
  useLayoutEffect(() => {
    field.current?.focus();
    field.current?.select();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      if (event.defaultPrevented) return;
      // The detail of a todo, a panel or a menu closes first.
      if (isTodoOpen()) return;
      if (document.querySelector('[role="dialog"], [role="menu"]') !== null) {
        return;
      }
      close();
    };
    // Before the panels, which are gone once they have read the key.
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [close]);

  return (
    <>
      <header className="flex items-center gap-1 pt-[calc(0.375rem+env(safe-area-inset-top))] pr-1 pb-1 pl-3 lg:h-14 lg:p-0">
        <h1 className="text-xl font-bold tracking-tight max-lg:sr-only lg:mr-4">
          Recherche
        </h1>
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-md border border-input pl-3 text-muted-foreground focus-within:border-ring focus-within:ring-1 focus-within:ring-ring lg:h-8.5 lg:max-w-120">
          <Search
            aria-hidden="true"
            className="size-4 flex-none stroke-[1.75]"
          />
          <input
            ref={field}
            role="searchbox"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Rechercher dans les titres et les notes"
            placeholder="Titre ou note"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Puts the keyboard of the iPhone away: the results are there.
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.currentTarget.blur();
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground lg:text-sm"
          />
          {query === "" ? null : (
            <button
              type="button"
              aria-label="Effacer la recherche"
              onClick={() => {
                setQuery("");
                field.current?.focus();
              }}
              className="grid size-11 flex-none place-items-center rounded-md hover:text-foreground lg:size-8"
            >
              <X
                aria-hidden="true"
                className="size-5 stroke-[1.75] lg:size-4"
              />
            </button>
          )}
        </div>
        <Button variant="ghost" className={WITHOUT_DETAIL} onClick={close}>
          Fermer
        </Button>
      </header>
      <HeaderNotices />
      <Results query={query.trim()} field={field} />
    </>
  );
}

function Results({
  query,
  field,
}: {
  query: string;
  field: RefObject<HTMLInputElement | null>;
}) {
  const today = useToday();
  const todos = useLiveQuery(readAll);
  const index = useMemo(() => todos && indexTodos(todos), [todos]);
  const filter = useSpaceFilter();
  const { heldIds } = useUndo();
  const results = useMemo(
    () => findTodos(index ?? [], query, heldIds),
    [index, query, heldIds],
  );
  const actions = useTodoActions(today);
  const openCapture = useOpenCapture();
  const list = useRef<HTMLDivElement>(null);

  const isShown = ({ item }: FoundTodo) => isInFilter(filter, item.space);
  const open = results.open.filter(isShown);
  const done = results.done.filter(isShown);
  const shown = [...open, ...done];
  const { first, hasMore, showMore } = useFirstOnes(done);

  if (query === "") {
    return (
      <p className="px-4 py-3 text-sm text-muted-foreground lg:px-0 lg:py-2.5 lg:text-[0.8125rem]">
        Cherche dans les titres et les notes, terminés compris. Les accents et
        les majuscules ne comptent pas.
      </p>
    );
  }
  if (index === undefined) return null;

  const maskedCount = results.open.length + results.done.length - shown.length;
  const maskedName = filter === "pro" ? "Perso" : "Pro";
  const foundIn = new Map(shown.map(({ item, found }) => [item, found]));
  const row = {
    today,
    actions,
    found: (item: PlacedTodo) => foundIn.get(item),
  };
  return (
    <div ref={list}>
      <p role="status" className="sr-only">
        {shown.length === 0
          ? "Aucun résultat"
          : `${shown.length} ${shown.length > 1 ? "résultats" : "résultat"}`}
      </p>
      {shown.length > 0 ? (
        <>
          <TodoList headings={["Projet", "Prévu ou fait", "Échéance"]}>
            {open.length === 0 ? null : (
              <TodoGroup
                {...row}
                title="À faire et en attente"
                count={open.length}
                items={open.map(({ item }) => item)}
                menu={null}
              />
            )}
            {done.length === 0 ? null : (
              <TodoGroup
                {...row}
                title="Terminés"
                count={done.length}
                items={first.map(({ item }) => item)}
                isHistory
                mark={(item) => ({
                  icon: CircleCheck,
                  label: "Fait",
                  text: formatPastDay(doneDay(item), today, { hasYear: true }),
                })}
              />
            )}
          </TodoList>
          {hasMore ? <OlderButton list={list} onShow={showMore} /> : null}
          <MaskedHint
            count={maskedCount}
            spaceName={maskedName}
            noun="résultat"
          />
        </>
      ) : maskedCount > 0 ? (
        <MaskedEmptyState
          title={`Aucun résultat en ${filter === "pro" ? "Pro" : "Perso"} pour « ${query} »`}
          count={maskedCount}
          spaceName={maskedName}
          noun="résultat"
        />
      ) : (
        <EmptyState
          title={`Aucun résultat pour « ${query} »`}
          action={
            <Button
              variant="outline"
              aria-haspopup="dialog"
              className="max-w-full"
              onClick={() => openCapture(field.current, query)}
            >
              <span className="truncate">Ajouter « {query} »</span>
            </Button>
          }
        >
          Essayez un mot plus court, ou ajoutez-le à vos todos.
        </EmptyState>
      )}
    </div>
  );
}
