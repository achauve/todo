"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { AddButton } from "@/features/capture/add-button";

import { CONFLICTS, isCurrent, MORE_SCREENS, TAB_SCREENS } from "./navigation";
import { ScreenCount } from "./screen-counts";
import { SyncRow } from "./sync-status";

const TAB =
  "relative flex h-13 flex-col items-center justify-center gap-px text-[0.6875rem]/3.5 font-medium text-muted-foreground aria-[current]:font-bold aria-[current]:text-foreground [&[aria-current]_svg]:stroke-[2.25]";

/** On mobile, fixed at the bottom of the screen: the addition, then the tabs. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] group-has-data-detail/shell:invisible lg:hidden">
      <AddButton place="tabs" />
      <nav aria-label="Écrans" className="grid grid-cols-5">
        {TAB_SCREENS.map((screen) => (
          <Link
            key={screen.href}
            href={screen.href}
            aria-current={isCurrent(screen, pathname) ? "page" : undefined}
            className={TAB}
          >
            <screen.icon aria-hidden="true" className="size-5 stroke-[1.75]" />
            {screen.shortLabel ?? screen.label}
            <ScreenCount
              screen={screen}
              className="absolute top-1 left-[calc(50%+0.5rem)] min-w-4 rounded-full bg-background px-1 text-center text-[0.6875rem]/4 font-bold text-foreground tabular-nums"
            />
          </Link>
        ))}
        <MoreTab pathname={pathname} />
      </nav>
    </div>
  );
}

/** The `lg` of Tailwind, from which the sidebar takes over. */
const WIDE_SCREEN = "(min-width: 64rem)";

/** « Plus »: the screens that have no tab, and the state of the sync. */
function MoreTab({ pathname }: { pathname: string }) {
  const [isOpen, setIsOpen] = useState(false);

  // A window made wider hides the menu: left open, it would still keep the
  // rest of the page out of reach.
  useEffect(() => {
    if (!isOpen) return;
    const wide = window.matchMedia(WIDE_SCREEN);
    const onChange = () => {
      if (wide.matches) setIsOpen(false);
    };
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, [isOpen]);

  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger
        className={TAB}
        aria-current={
          [...MORE_SCREENS, CONFLICTS].some((screen) =>
            isCurrent(screen, pathname),
          ) || undefined
        }
      >
        <Ellipsis aria-hidden="true" className="size-5 stroke-[1.75]" />
        Plus
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-20 bg-overlay lg:hidden" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-21 rounded-t-xl bg-popover pt-1 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-popover-foreground shadow-(--elevation) lg:hidden">
          <Dialog.Title className="sr-only">Plus d’écrans</Dialog.Title>
          <nav aria-label="Plus d’écrans">
            {MORE_SCREENS.map((screen) => (
              <Link
                key={screen.href}
                href={screen.href}
                aria-current={isCurrent(screen, pathname) ? "page" : undefined}
                onClick={() => setIsOpen(false)}
                className="flex min-h-11 items-center gap-3 px-4 hover:bg-accent aria-[current=page]:bg-accent"
              >
                <screen.icon
                  aria-hidden="true"
                  className="size-5 flex-none stroke-[1.75] text-muted-foreground"
                />
                <span className="flex-1">{screen.label}</span>
                <ScreenCount
                  screen={screen}
                  className="text-sm text-muted-foreground tabular-nums"
                />
              </Link>
            ))}
          </nav>
          <div className="border-t border-border">
            <SyncRow className="min-h-11 gap-3 rounded-none px-4 text-base [&>svg]:size-5" />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
