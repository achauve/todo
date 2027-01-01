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
import { showNextSpaceFilter } from "@/lib/space-filter";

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

/** Between G and the letter of the screen. */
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
  /** When G was pressed, if the next key is the one of a screen. */
  const sequenceStart = useRef<number | null>(null);

  const openHelp = useCallback<OpenHelp>((from) => {
    opener.current = from;
    setIsHelpOpen(true);
  }, []);

  useEffect(() => {
    /** Whether the key was for us. */
    const handle = (key: string, isAfterG: boolean): boolean => {
      const screen = isAfterG
        ? SCREEN_KEYS.find(([letter]) => letter === key)?.[1]
        : undefined;
      if (screen !== undefined) {
        router.push(screen.href);
        return true;
      }
      switch (key) {
        case "g":
          sequenceStart.current = performance.now();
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
      const start = sequenceStart.current;
      sequenceStart.current = null;
      const key = shortcutKey(event);
      if (key === null) return;
      const isAfterG =
        start !== null && performance.now() - start < SEQUENCE_MS;
      if (!handle(key, isAfterG)) return;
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
