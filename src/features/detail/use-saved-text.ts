"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Long enough not to send every letter, short enough not to lose a word. */
export const SAVE_DELAY_MS = 500;

/**
 * A text saved as it is typed. While it is being written, what comes from
 * another device does not replace it.
 */
export function useSavedText(
  saved: string,
  {
    keep,
    save,
  }: {
    /** At each key, at once: what a page that closes does not lose. */
    keep: (text: string) => void;
    save: (text: string) => void;
  },
) {
  /** What is typed; null when nobody writes. */
  const [draft, setDraft] = useState<string | null>(null);
  const unsaved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (unsaved.current === null) return;
    latestSave.current(unsaved.current);
    unsaved.current = null;
  }, []);

  useEffect(() => {
    // The app goes to the background: it may never come back.
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  return {
    value: draft ?? saved,
    change(text: string) {
      setDraft(text);
      keep(text);
      unsaved.current = text;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    /** The field is left. */
    finish() {
      flush();
      setDraft(null);
    },
  };
}
