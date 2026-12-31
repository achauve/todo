"use client";

import { useRef, useState, type PointerEvent } from "react";

/** How far a row opens: the width of what it uncovers. */
export const SWIPE_WIDTH = 128;
/** Let go past this, it is done. */
const THRESHOLD = 88;
/** Before this, the finger may still be scrolling or tapping. */
const SLOP = 10;

/**
 * Slides a row to the left with the finger. The scroll of the page stays to
 * the browser: the row needs `touch-action: pan-y`.
 */
export function useSwipeLeft(onSwipe: () => void) {
  const [offset, setOffset] = useState(0);
  const start = useRef<{ x: number; y: number; isSliding: boolean } | null>(
    null,
  );
  /** The finger slid: what it lifts from must not take it for a tap. */
  const hasSlid = useRef(false);

  const stop = () => {
    start.current = null;
    setOffset(0);
  };

  return {
    offset,
    handlers: {
      onPointerDown(event: PointerEvent) {
        hasSlid.current = false;
        if (event.pointerType !== "touch" || !event.isPrimary) return;
        // React also hands over the events of the panels opened from the row.
        if (!event.currentTarget.contains(event.target as Node)) return;
        start.current = {
          x: event.clientX,
          y: event.clientY,
          isSliding: false,
        };
      },
      onPointerMove(event: PointerEvent) {
        const from = start.current;
        if (from === null || !event.isPrimary) return;
        const x = event.clientX - from.x;
        const y = event.clientY - from.y;
        if (!from.isSliding) {
          if (Math.max(Math.abs(x), Math.abs(y)) < SLOP) return;
          if (x > -SLOP || Math.abs(y) > Math.abs(x)) return stop();
          from.isSliding = true;
          hasSlid.current = true;
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }
        setOffset(Math.max(-SWIPE_WIDTH, Math.min(0, x)));
      },
      onPointerUp(event: PointerEvent) {
        const from = start.current;
        stop();
        if (from?.isSliding && event.clientX - from.x <= -THRESHOLD) onSwipe();
      },
      onPointerCancel: stop,
      onClickCapture(event: {
        preventDefault(): void;
        stopPropagation(): void;
      }) {
        if (!hasSlid.current) return;
        hasSlid.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
