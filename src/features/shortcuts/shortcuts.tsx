"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  DONE,
  INBOX,
  PROJECTS,
  SEARCH_PAGE,
  TODAY,
  UPCOMING,
  WAITING,
  type Screen,
} from "@/components/app-shell/navigation";
import { openSearchFromApp } from "@/components/app-shell/search-link";
import { shortcutKey } from "@/lib/shortcuts";
import {
  showEveryPriority,
  showNextSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";
import { PRIORITIES, type Priority } from "@/lib/model/schema";

import { ShortcutsHelp } from "./shortcuts-help";

/** After G. */
export const SCREEN_KEYS: readonly (readonly [string, Screen])[] = [
  ["a", TODAY],
  ["b", INBOX],
  ["v", UPCOMING],
  ["w", WAITING],
  ["t", DONE],
  ["p", PROJECTS],
];

/**
 * After P: the priority that the key of a digit names. Read by its place, as a
 * French keyboard asks for Shift to type a digit.
 */
const priorityAt = (code: string): Priority | undefined =>
  PRIORITIES.find((priority) =>
    [`Digit${priority[1]}`, `Numpad${priority[1]}`].includes(code),
  );

/** Between G or P and the key that follows. */
export const SEQUENCE_MS = 1_500;

type OpenHelp = (opener: HTMLElement | null) => void;

const HelpContext = createContext<OpenHelp>(() => {});

/** Opens the help, from the element that gets the focus back. */
export const useOpenShortcutsHelp = () => useContext(HelpContext);

/**
 * The shortcuts that work on every screen. The others are with what they act
 * on: N with quick capture, Z with « Annuler », those of a list with its rows.
 */
export function Shortcuts({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  /** G or P, when it was the last key pressed: the next one goes with it. */
  const sequence = useRef<{ key: string; at: number } | null>(null);

  const openHelp = useCallback<OpenHelp>((from) => {
    opener.current = from;
    setIsHelpOpen(true);
  }, []);

  useEffect(() => {
    /** Whether the key was for us. */
    const handle = (
      key: string,
      code: string,
      first: string | undefined,
    ): boolean => {
      const screen =
        first === "g"
          ? SCREEN_KEYS.find(([letter]) => letter === key)?.[1]
          : undefined;
      if (screen !== undefined) {
        router.push(screen.href);
        return true;
      }
      if (first === "p") {
        const priority = priorityAt(code);
        if (priority !== undefined) {
          togglePriorityFilter(priority);
          return true;
        }
        if (key === "t") {
          showEveryPriority();
          return true;
        }
      }
      switch (key) {
        case "g":
        case "p":
          sequence.current = { key, at: performance.now() };
          return true;
        case "/":
          if (pathname === SEARCH_PAGE) {
            document
              .querySelector<HTMLInputElement>('[role="searchbox"]')
              ?.select();
          } else {
            openSearchFromApp(router);
          }
          return true;
        case "f":
          showNextSpaceFilter();
          return true;
        case "?":
          openHelp(document.activeElement as HTMLElement | null);
          return true;
        default:
          return false;
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // On its way to another key.
      if (event.key === "Shift") return;
      const last = sequence.current;
      sequence.current = null;
      const key = shortcutKey(event);
      if (key === null) return;
      const first =
        last !== null && performance.now() - last.at < SEQUENCE_MS
          ? last.key
          : undefined;
      if (!handle(key, event.code, first)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Before the rows: W after G is not for them.
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [router, pathname, openHelp]);

  return (
    <HelpContext value={openHelp}>
      {children}
      {isHelpOpen ? (
        <ShortcutsHelp opener={opener} onClose={() => setIsHelpOpen(false)} />
      ) : null}
    </HelpContext>
  );
}
