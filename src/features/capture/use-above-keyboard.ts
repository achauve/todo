"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Gives an element fixed at the bottom the height that the keyboard of iOS
 * hides, in `--below`: iOS draws its keyboard over the page, which keeps its
 * size.
 */
export function useAboveKeyboard(element: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      // Zoomed in by the person: the keyboard is not what hides the page.
      const hidden =
        viewport.scale > 1.01
          ? 0
          : document.documentElement.clientHeight -
            viewport.offsetTop -
            viewport.height;
      element.current?.style.setProperty(
        "--below",
        `${Math.max(0, Math.round(hidden))}px`,
      );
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
