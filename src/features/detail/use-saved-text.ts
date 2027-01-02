"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Long enough not to send every letter, short enough not to lose a word. */
export const SAVE_DELAY_MS = 500;

/**
 * A text saved as it is typed. While it is being written, what comes from
 * another device does not replace it. One that could not be saved stays in the
 * field, and is saved again at the next occasion.
 */
export function useSavedText(
  saved: string,
  {
    unsaved: left,
    keep,
    save,
    end,
  }: {
    /** What the field had not saved when it was last closed. */
    unsaved: string | undefined;
    /** At each key, at once: what a page that closes does not lose. */
    keep: (text: string) => void;
    /** False when it failed. */
    save: (text: string) => Promise<boolean>;
    /** The field is left and saved: it shows what is saved again. */
    end: () => void;
  },
) {
  /** What is typed; null when what is saved shows. */
  const [draft, setDraft] = useState(left ?? null);
  const unsaved = useRef(left ?? null);
  const isWriting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ save, end });
  useEffect(() => {
    latest.current = { save, end };
  });

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const text = unsaved.current;
    if (text !== null) {
      if (!(await latest.current.save(text))) return;
      // Something else was typed meanwhile: its own save comes.
      if (unsaved.current !== text) return;
      unsaved.current = null;
    }
    if (isWriting.current) return;
    setDraft(null);
    latest.current.end();
  }, []);

  useEffect(() => {
    void flush();
    // In the background, the app may never come back; once back, what failed
    // is tried again.
    const onVisibility = () => void flush();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      isWriting.current = false;
      void flush();
    };
  }, [flush]);

  const change = (text: string) => {
    isWriting.current = true;
    setDraft(text);
    keep(text);
    unsaved.current = text;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };
  /** The field is left. */
  const finish = () => {
    isWriting.current = false;
    void flush();
  };
  return {
    value: draft ?? saved,
    change,
    finish,
    /** Changes what is not saved yet. False when everything is. */
    changeUnsaved(rewrite: (text: string) => string | null): boolean {
      if (unsaved.current === null) return false;
      const text = rewrite(unsaved.current);
      if (text !== null) change(text);
      finish();
      return true;
    },
  };
}
