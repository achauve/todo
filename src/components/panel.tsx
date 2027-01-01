"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useRef, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { useAboveKeyboard } from "@/features/capture/use-above-keyboard";
import { cn } from "@/lib/utils";

/** The element that takes the focus back. */
export type Opener = RefObject<HTMLElement | null>;

/** The buttons at the end of a panel. */
export const PANEL_ACTIONS =
  "mt-1 grid grid-cols-2 gap-2 lg:flex lg:justify-end";
/** Its text. */
export const PANEL_TEXT =
  "text-[0.9375rem]/5.5 text-muted-foreground lg:text-sm/5";

/** A sheet from the bottom on mobile, a window on desktop. */
export function Panel({
  title,
  opener,
  onClose,
  className,
  children,
}: {
  title: string;
  opener: Opener;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-20 bg-overlay" />
        <PanelPopup title={title} opener={opener} className={className}>
          {children}
        </PanelPopup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PanelPopup({
  title,
  opener,
  className,
  children,
}: {
  title: string;
  opener: Opener;
  className?: string;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAboveKeyboard(popup);
  return (
    <Dialog.Popup
      ref={popup}
      finalFocus={opener}
      className={cn(
        "fixed inset-x-0 bottom-(--below,0px) z-21 grid max-h-[calc(100dvh-var(--below,0px)-env(safe-area-inset-top))] gap-3 overflow-y-auto rounded-t-xl bg-popover px-4 pt-5 pb-[calc(1rem+max(0px,env(safe-area-inset-bottom)-var(--below,0px)))] text-popover-foreground shadow-(--elevation) outline-none lg:inset-x-auto lg:top-36 lg:bottom-auto lg:left-1/2 lg:w-108 lg:-translate-x-1/2 lg:rounded-[0.625rem] lg:p-5",
        className,
      )}
    >
      <Dialog.Title className="text-lg/6 font-semibold wrap-anywhere">
        {title}
      </Dialog.Title>
      {children}
    </Dialog.Popup>
  );
}

/** Asks before it acts. The focus starts on what changes nothing. */
export function ConfirmDialog({
  title,
  text,
  action,
  isDestructive = false,
  opener,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  isDestructive?: boolean;
  opener: Opener;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Panel title={title} opener={opener} onClose={onClose}>
      <Dialog.Description className={PANEL_TEXT}>{text}</Dialog.Description>
      <div className={PANEL_ACTIONS}>
        <Button variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button
          variant={isDestructive ? "destructive" : "primary"}
          onClick={onConfirm}
        >
          {action}
        </Button>
      </div>
    </Panel>
  );
}
