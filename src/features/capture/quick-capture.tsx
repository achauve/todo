"use client";

import { Dialog } from "@base-ui/react/dialog";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

import { isCurrent, PROJECTS } from "@/components/app-shell/navigation";
import { useToday } from "@/lib/dates/use-today";
import { writeWaiting } from "@/lib/local-db/capture";
import {
  readCapture,
  updateCapture,
  useCaptureState,
} from "@/lib/local-db/capture-store";
import { getLocalDb } from "@/lib/local-db/db";
import { useProjects } from "@/lib/local-db/use-projects";
import { useSpaceFilter } from "@/lib/space-filter";

import { CaptureContext, type OpenCapture } from "./capture-context";
import { CaptureForm, type Picker } from "./capture-form";
import { EMPTY_DRAFT } from "./read-draft";
import { useAboveKeyboard } from "./use-above-keyboard";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest("input, textarea, select") !== null);

/**
 * Quick capture, over any screen without leaving it. It opens with the buttons
 * « Ajouter un todo » (./add-button) and with the key N.
 */
export function QuickCapture({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback<OpenCapture>((from, start) => {
    opener.current = from;
    // Choices left without a title are not a draft.
    if (readCapture().draft?.title.trim() === "")
      updateCapture({ draft: null });
    if (start !== undefined && readCapture().draft === null)
      updateCapture({ draft: { ...EMPTY_DRAFT, title: start } });
    // iOS shows the keyboard only for a focus given during the tap itself.
    flushSync(() => setIsOpen(true));
    title.current?.focus();
  }, []);

  // What the last visit had no time to write.
  useEffect(() => {
    void writeWaiting(getLocalDb());
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "n" || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="menu"]') !== null)
        return;
      event.preventDefault();
      open(document.activeElement as HTMLElement | null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <CaptureContext value={open}>
      {children}
      <Dialog.Root
        open={isOpen}
        onOpenChange={(next, details) => {
          // Escape closes what is open inside first.
          if (details.reason === "escape-key" && picker !== null) {
            details.cancel();
            setPicker(null);
            title.current?.focus();
            return;
          }
          setIsOpen(next);
          setPicker(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-20 bg-overlay" />
          <CapturePopup title={title} opener={opener}>
            <CaptureContent
              title={title}
              picker={picker}
              onPickerChange={setPicker}
            />
          </CapturePopup>
        </Dialog.Portal>
      </Dialog.Root>
    </CaptureContext>
  );
}

function CapturePopup({
  title,
  opener,
  children,
}: {
  title: React.RefObject<HTMLTextAreaElement | null>;
  opener: React.RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAboveKeyboard(popup);
  return (
    <Dialog.Popup
      ref={popup}
      initialFocus={title}
      finalFocus={opener}
      className="fixed inset-x-0 bottom-(--below,0px) z-21 max-h-[calc(100dvh-var(--below,0px)-env(safe-area-inset-top))] overflow-y-auto rounded-t-xl bg-popover pb-[max(0px,env(safe-area-inset-bottom)-var(--below,0px))] text-popover-foreground shadow-(--elevation) lg:inset-x-auto lg:top-28 lg:bottom-auto lg:left-1/2 lg:max-h-[calc(100dvh-8rem)] lg:w-xl lg:-translate-x-1/2 lg:rounded-[0.625rem] lg:pb-0"
    >
      <Dialog.Title className="sr-only">Ajouter un todo</Dialog.Title>
      {children}
    </Dialog.Popup>
  );
}

/** Reads what the form starts from; there only while the panel is open. */
function CaptureContent(props: {
  title: React.RefObject<HTMLTextAreaElement | null>;
  picker: Picker | null;
  onPickerChange: (picker: Picker | null) => void;
}) {
  const today = useToday();
  const pathname = usePathname();
  const openId = useSearchParams().get("id");
  const filter = useSpaceFilter();
  const { draft, lastSpace } = useCaptureState();
  const projects = useProjects();
  return (
    <CaptureForm
      {...props}
      draft={draft}
      context={{
        today,
        startDate: pathname === "/" ? today : null,
        startSpace: filter === "all" ? (lastSpace ?? "pro") : filter,
        startProjectId: isCurrent(PROJECTS, pathname) ? openId : null,
        projects,
      }}
    />
  );
}
