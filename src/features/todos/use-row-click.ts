"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";

import { openTodo, TITLE_BUTTON } from "./open-todo";

/** On what does nothing when clicked, in a row. */
export const INERT = { "data-inert": true };
/** What does not open: the buttons have their own effect. */
const NOT_OPENING = `button:not(${TITLE_BUTTON}), a, [data-inert]`;

/** The text selected in a row, or "". */
function selectedIn(row: Element): string {
  const selection = window.getSelection();
  return selection?.containsNode(row, true) ? selection.toString() : "";
}

/**
 * Opens the detail from anywhere in a row but its buttons. For the mouse and
 * the finger only: the title stays the one button that opens it, for the
 * keyboard and the screen readers.
 */
export function useRowClick(id: string) {
  /** Where the press that ends in a click began. */
  const press = useRef<{ target: Element; selected: string } | null>(null);
  return {
    onPointerDownCapture(event: PointerEvent) {
      press.current = {
        target: event.target as Element,
        selected: selectedIn(event.currentTarget),
      };
    },
    onClick(event: MouseEvent) {
      const row = event.currentTarget;
      const target = event.target as Element;
      const from = press.current;
      press.current = null;
      // React also hands over the clicks in the panels opened from the row.
      const opens = (element: Element) =>
        row.contains(element) && element.closest(NOT_OPENING) === null;
      // The title opens by itself.
      if (!opens(target) || target.closest(TITLE_BUTTON)) return;
      // Begun on a button, or on what covered the row: a press that closes a
      // menu. `detail` is 0 for a click that no press made.
      if (event.detail > 0 && (from === null || !opens(from.target))) return;
      // The press selected some text. One selected before is still there: the
      // browser drops it after the click.
      const selected = selectedIn(row);
      if (selected !== "" && selected !== from?.selected) return;
      openTodo(id);
    },
  };
}
