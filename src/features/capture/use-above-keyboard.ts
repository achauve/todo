"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Gives a fixed element the height that the keyboard of iOS hides at the
 * bottom, in `--below`, and the one it pushes out at the top, in `--above`: iOS
 * draws its keyboard over the page, which keeps its size.
 */
export function useAboveKeyboard(element: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      // Zoomed in by the person: the keyboard is not what hides the page.
      const isZoomed = viewport.scale > 1.01;
      const above = isZoomed ? 0 : viewport.offsetTop;
      const below = isZoomed
        ? 0
        : document.documentElement.clientHeight - above - viewport.height;
      const { style } = element.current ?? {};
      style?.setProperty("--above", `${Math.max(0, Math.round(above))}px`);
      style?.setProperty("--below", `${Math.max(0, Math.round(below))}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [element]);
}
