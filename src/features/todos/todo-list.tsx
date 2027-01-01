"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import type { PlacedTodo } from "@/lib/local-db/reads";
import { isFreeKey } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

import { TITLE_BUTTON } from "./open-todo";
import { COLUMNS, TodoRow, WITHOUT_DETAIL } from "./todo-row";

type RowProps = Omit<Parameters<typeof TodoRow>[0], "item">;

function Rows({ items, ...row }: RowProps & { items: readonly PlacedTodo[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.todo.id}>
          <TodoRow item={item} {...row} />
        </li>
      ))}
    </ul>
  );
}

/** What the columns hold between the title and the buttons. */
export type Headings = readonly [string, string, string];

const HEADING_COLUMNS = ["col-start-3", "col-start-4", "col-start-5"];
const DATES: Headings = ["Projet", "Prévu", "Échéance"];

/** The headings of the columns, on desktop. The rows say the same in words. */
function ColumnHeadings({ names }: { names: Headings }) {
  return (
    <div
      aria-hidden="true"
      className={cn(COLUMNS, "hidden text-[0.8125rem]/6 text-muted-foreground")}
    >
      <span className="col-start-2">Todo</span>
      {names.map((name, index) => (
        <span
          key={index}
          className={cn(HEADING_COLUMNS[index], index < 2 && WITHOUT_DETAIL)}
        >
          {name}
        </span>
      ))}
    </div>
  );
}

const HEAD =
  "flex min-h-11 items-center gap-2 border-b border-border pr-1 pl-4 lg:min-h-9 lg:px-0";
const TITLE = "text-sm font-semibold";

function Count({ children }: { children: number }) {
  return (
    <span className="ml-1 font-normal text-muted-foreground">{children}</span>
  );
}

/** A named part of the list. */
export function TodoGroup({
  title,
  count,
  isLate = false,
  isSticky = false,
  action,
  items,
  ...row
}: RowProps & {
  title: string;
  /** The number of its todos, when it says something. */
  count?: number;
  isLate?: boolean;
  /** The title stays in sight as its rows scroll. */
  isSticky?: boolean;
  /** On the right of the title. */
  action?: ReactNode;
  items: readonly PlacedTodo[];
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "not-first:mt-2 lg:not-first:mt-4",
        // What takes the focus does not hide behind the title.
        isSticky && "[&_button]:scroll-mt-12",
      )}
    >
      <div className={cn(HEAD, isSticky && "sticky top-0 z-2 bg-background")}>
        <h2 id={id} className={cn(TITLE, "flex-1", isLate && "text-late")}>
          {title}
          {count === undefined ? null : (
            <>
              {" "}
              <Count>{count}</Count>
            </>
          )}
        </h2>
        {action}
      </div>
      <Rows items={items} {...row} />
    </section>
  );
}

/** A group that opens on demand: what is done. */
export function FoldedTodoGroup({
  title,
  items,
  ...row
}: RowProps & { title: string; items: readonly PlacedTodo[] }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <section aria-labelledby={id} className="not-first:mt-2 lg:not-first:mt-4">
      <h2 id={id} className={cn(HEAD, TITLE)}>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-h-11 flex-1 items-center lg:min-h-9"
        >
          <span>
            {title} <Count>{items.length}</Count>
          </span>
          <Chevron
            aria-hidden="true"
            className="ml-1 size-4 text-muted-foreground"
          />
        </button>
      </h2>
      {isOpen ? <Rows items={items} {...row} /> : null}
    </section>
  );
}

/**
 * A row leaves with the focus that was on it, when its todo is postponed or
 * goes to « Faits »: the row that took its place takes the focus too, or the
 * keyboard would start again from the top of the page.
 */
function useKeptFocus(list: RefObject<HTMLElement | null>): void {
  const last = useRef<{
    element: HTMLElement;
    index: number;
    selector: string;
  } | null>(null);
  // Layout effects, here and below: no focus nor key is missed once the list
  // shows.
  useLayoutEffect(() => {
    const root = list.current;
    if (root === null) return;
    const onFocusIn = ({ target }: FocusEvent) => {
      const element = target as HTMLElement;
      const row = element.closest("li");
      // From title to title: « Entrée » opens it, and ticks a checkbox.
      const selector = element.matches(TITLE_BUTTON)
        ? TITLE_BUTTON
        : '[role="checkbox"]';
      const index = [...root.querySelectorAll(selector)].findIndex((found) =>
        row?.contains(found),
      );
      last.current = index === -1 ? null : { element, index, selector };
    };
    /** Elsewhere on purpose: only a row that leaves gives its focus. */
    const onPointerDown = ({ target }: PointerEvent) => {
      if (!root.contains(target as Node)) last.current = null;
    };
    const observer = new MutationObserver(() => {
      if (last.current === null || last.current.element.isConnected) return;
      const { index, selector } = last.current;
      // A menu that closes gives the focus back first.
      requestAnimationFrame(() => {
        const { activeElement } = document;
        if (activeElement !== null && activeElement !== document.body) return;
        last.current = null;
        const rows = root.querySelectorAll<HTMLElement>(selector);
        (rows[Math.min(index, rows.length - 1)] ?? root).focus();
      });
    });
    root.addEventListener("focusin", onFocusIn);
    document.addEventListener("pointerdown", onPointerDown);
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      root.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("pointerdown", onPointerDown);
      observer.disconnect();
    };
  }, [list]);
}

/** The arrows go from one todo to the next, and into the list at first. */
function useArrows(list: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const step =
        event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (step === 0 || event.shiftKey || !isFreeKey(event)) return;
      const { activeElement } = document;
      // They change the choice of a group of radio buttons.
      if (activeElement?.matches("input")) return;
      const root = list.current;
      if (root === null) return;
      const titles = [...root.querySelectorAll<HTMLElement>(TITLE_BUTTON)];
      const row = activeElement?.closest("li");
      let index = titles.findIndex((title) => row?.contains(title));
      // From the detail, next to the list.
      if (index === -1) {
        index = titles.findIndex((title) => title.ariaCurrent === "true");
      }
      const next = titles[index === -1 ? 0 : index + step];
      if (next === undefined) return;
      next.focus();
      // Behind a detail that covers it, the list takes no focus.
      if (document.activeElement === next) event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [list]);
}

/** Holds the groups of a screen. */
export function TodoList({
  hasHeadings = true,
  headings = DATES,
  children,
}: {
  hasHeadings?: boolean;
  headings?: Headings;
  children: ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  useKeptFocus(list);
  useArrows(list);
  return (
    <div ref={list} tabIndex={-1} className="outline-none">
      {hasHeadings ? <ColumnHeadings names={headings} /> : null}
      <div>{children}</div>
    </div>
  );
}
