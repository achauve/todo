"use client";

import { useSearchParams } from "next/navigation";

/**
 * The todo whose detail is open, in the address of the screen (`?todo=<id>`):
 * the « back » of the browser closes it, and a reload keeps it.
 */
const PARAM = "todo";
/** In the state of the history: the entry under this one is the list. */
const FROM_LIST = "isTodoOverList";

/** During the prerender, only under a `Suspense`. */
export const useOpenTodoId = (): string | null => useSearchParams().get(PARAM);

/**
 * Whether a detail shows, outside of a render, as for a key. Not read in the
 * address: it can still have a todo deleted on another device.
 */
export const isTodoOpen = (): boolean =>
  document.querySelector("[data-detail]") !== null;

function addressWith(id: string | null): string {
  const url = new URL(window.location.href);
  if (id === null) url.searchParams.delete(PARAM);
  else url.searchParams.set(PARAM, id);
  return `${url.pathname}${url.search}`;
}

const isOverList = (): boolean =>
  (window.history.state as Record<string, unknown> | null)?.[FROM_LIST] ===
  true;

export function openTodo(id: string): void {
  const current = new URLSearchParams(window.location.search).get(PARAM);
  if (current === id) return;
  // From one todo to the next: « back » still leads to the list.
  // A state of our own each time: Next.js takes one that holds its marks for a
  // change it made itself, and does not see the new address.
  if (current === null) {
    window.history.pushState({ [FROM_LIST]: true }, "", addressWith(id));
  } else {
    window.history.replaceState(
      { [FROM_LIST]: isOverList() },
      "",
      addressWith(id),
    );
  }
}

/** The state of the entry being left: each entry has its own object. */
let leftState: unknown = null;

export function closeTodo(): void {
  if (!isOverList()) {
    window.history.replaceState(null, "", addressWith(null));
    return;
  }
  // « back » takes a moment: a second press would leave the list too.
  if (window.history.state === leftState) return;
  leftState = window.history.state;
  window.history.back();
}

/** The title of a row: a click opens it. */
export const TITLE_BUTTON = "[data-todo-title]";

/** The title of a row, where the focus comes back from the detail. */
export const titleButtonOf = (id: string): HTMLElement | null =>
  document.querySelector(`[data-todo-title="${CSS.escape(id)}"]`);
