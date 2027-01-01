"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const UNDO_DELAY_MS = 6_000;

export interface UndoMessage {
  /** What was just done. */
  text: string;
  /** Left out for what cannot be undone: the message only says it. */
  undo?: () => Promise<unknown>;
  /** The row that must not move while the message shows. */
  heldId?: string;
}

interface Undo {
  /** Says what was done, with « Annuler ». Takes the place of the one before. */
  showUndo: (message: UndoMessage) => void;
  /** The rows that stay where they are until the message goes. */
  heldIds: ReadonlySet<string>;
}

const NOTHING_HELD: ReadonlySet<string> = new Set();

const UndoContext = createContext<Undo>({
  showUndo: () => {},
  heldIds: NOTHING_HELD,
});

export const useUndo = (): Undo => useContext(UndoContext);

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

/**
 * The message « Annuler », one for all the screens. It leaves after six
 * seconds, unless the pointer or the focus is on it. The key Z undoes too.
 */
export function UndoProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<UndoMessage | null>(null);
  const [heldIds, setHeldIds] = useState(NOTHING_HELD);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const showUndo = useCallback((next: UndoMessage) => {
    setMessage(next);
    const { heldId } = next;
    // The rows of the messages before stay too: the list never moves under
    // the finger of someone who ticks several todos in a row.
    if (heldId !== undefined) setHeldIds((held) => new Set(held).add(heldId));
  }, []);

  const close = useCallback(() => {
    setMessage(null);
    setHeldIds(NOTHING_HELD);
    // The message leaves from under the pointer without a word.
    setIsHovered(false);
    setIsFocused(false);
  }, []);

  const isPaused = isHovered || isFocused;
  useEffect(() => {
    if (message === null || isPaused) return;
    const timer = setTimeout(close, UNDO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [message, isPaused, close]);

  const undo = useCallback(() => {
    if (message?.undo === undefined) return;
    close();
    message
      .undo()
      .catch((error: unknown) => console.error("Undo failed", error));
  }, [message, close]);

  useEffect(() => {
    if (message?.undo === undefined) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== "z" || event.repeat) return;
      if (event.defaultPrevented || isTyping(event.target)) return;
      // Behind a panel, nobody sees what the key would undo.
      if (document.querySelector('[role="dialog"], [role="menu"]') !== null) {
        return;
      }
      undo();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [message, undo]);

  const value = useMemo(() => ({ showUndo, heldIds }), [showUndo, heldIds]);
  return (
    <UndoContext value={value}>
      {children}
      {/* Always there: a region added with its text may not be read out. */}
      <div role="status">
        {message === null ? null : (
          <div
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setIsHovered(true);
            }}
            onPointerLeave={() => setIsHovered(false)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            className="fixed inset-x-3 bottom-[calc(7.25rem+env(safe-area-inset-bottom))] z-15 flex min-h-11 items-center rounded-md bg-primary pl-3.5 text-[0.9375rem] text-primary-foreground shadow-(--elevation) lg:right-auto lg:bottom-6 lg:left-64 lg:min-h-10 lg:w-104 lg:text-sm"
          >
            <span className="min-w-0 flex-1 py-1.5 wrap-anywhere">
              {message.text}
            </span>
            {message.undo === undefined ? null : (
              <>
                <button
                  type="button"
                  onClick={undo}
                  aria-keyshortcuts="z"
                  className="min-h-11 px-3.5 font-bold underline underline-offset-3 -outline-offset-4 focus-visible:outline-primary-foreground lg:min-h-10"
                >
                  Annuler
                </button>
                <kbd
                  aria-hidden="true"
                  className="mr-3.5 min-w-5 rounded-sm bg-background px-1.25 text-center font-sans text-xs/4.5 font-medium text-muted-foreground max-lg:hidden"
                >
                  Z
                </kbd>
              </>
            )}
          </div>
        )}
      </div>
    </UndoContext>
  );
}
