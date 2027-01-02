"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";

import { Kbd } from "@/components/kbd";
import { Button } from "@/components/ui/button";
import { useAboveKeyboard } from "@/features/capture/use-above-keyboard";
import { NOTE_MAX_LENGTH } from "@/lib/model/schema";
import { setTask } from "@/lib/note-tasks";

import { NoteLink, shortAddress } from "./note-link";
import { splitLinks } from "./note-links";
import type { OnTask } from "./note-markdown";
import { useSavedText } from "./use-saved-text";

const PLACE = "flex h-56 flex-[1_0_14rem]! flex-col px-4 pb-2";
const HEAD = "flex min-h-11 items-center justify-between lg:min-h-10";
const HEAD_BUTTON = "-mr-3.5 lg:-mr-2 lg:min-h-8 lg:px-2 lg:text-[0.8125rem]";
const TITLE = "text-sm/5 font-semibold";
const BOX =
  "relative block min-h-0 w-full flex-1 overflow-y-auto overscroll-contain rounded-md border border-input bg-background px-3 py-2.5 text-base/6 wrap-anywhere focus-visible:-outline-offset-1 lg:py-2 lg:text-sm/5.25";

/** Kept once loaded: the next notes are formatted at once. */
let loaded: typeof import("./note-markdown") | null = null;

/**
 * What formats a note comes with the first detail. Until then, and if it
 * never comes, the note is shown as it is typed.
 */
function useMarkdown() {
  const [markdown, setMarkdown] = useState(loaded);
  useEffect(() => {
    if (loaded !== null) return;
    let isHere = true;
    import("./note-markdown").then(
      (module) => {
        loaded = module;
        if (isHere) setMarkdown(module);
      },
      () => {},
    );
    return () => {
      isHere = false;
    };
  }, []);
  return markdown;
}

/** Where the line pressed ends in the note, or the end of the note. */
function endOfPressedLine(
  { currentTarget, clientY }: MouseEvent<HTMLElement>,
  note: string,
): number {
  let at: number | null = null;
  for (const line of currentTarget.querySelectorAll<HTMLElement>("[data-at]")) {
    if (line.getBoundingClientRect().top > clientY) break;
    at = Number(line.dataset.at);
  }
  const end = at === null ? -1 : note.indexOf("\n", at);
  return end === -1 ? note.length : end;
}

/** When the caret is out of sight, brings its line to the top quarter. */
function revealCaret(field: HTMLTextAreaElement): void {
  const before = field.cloneNode() as HTMLTextAreaElement;
  before.value = field.value.slice(0, field.selectionEnd);
  before.style.cssText = `position: absolute; visibility: hidden; height: 0; width: ${field.offsetWidth}px`;
  field.after(before);
  const line = before.scrollHeight;
  before.remove();
  const { scrollTop, clientHeight } = field;
  if (line > scrollTop + 24 && line <= scrollTop + clientHeight) return;
  field.scrollTop = line - clientHeight / 4;
}

/** Read, its links open and its boxes tick; pressed elsewhere, it is written. */
export function NoteField({
  title,
  note: saved,
  unsaved,
  onType,
  onSave,
  onEnd,
  onTask,
}: {
  title: string;
  note: string;
  unsaved: string | undefined;
  /** At each key. */
  onType: (note: string) => void;
  /** What is stored then; null when it failed. */
  onSave: (note: string) => Promise<string | null>;
  /** Left, and saved. */
  onEnd: () => void;
  onTask: (seen: string, ...task: Parameters<OnTask>) => void;
}) {
  const markdown = useMarkdown();
  /** Where the writing starts; null while the note is read. */
  const [caret, setCaret] = useState<number | null>(null);
  const text = useSavedText(saved, {
    unsaved,
    keep: onType,
    save: onSave,
    end: onEnd,
  });
  const note = text.value;
  const reading = useRef<HTMLDivElement>(null);
  const scrolled = useRef(0);

  useLayoutEffect(() => {
    if (caret === null) reading.current?.scrollTo?.({ top: scrolled.current });
  }, [caret]);

  const write = (from: number) => {
    scrolled.current = reading.current?.scrollTop ?? 0;
    setCaret(from);
  };

  if (caret !== null) {
    return (
      <Writing
        title={title}
        caret={caret}
        value={note}
        onChange={text.change}
        onLeave={() => {
          text.finish();
          setCaret(null);
        }}
      />
    );
  }
  return (
    <div className={PLACE}>
      <div className={HEAD}>
        <h3 className={TITLE}>Note</h3>
        {note !== "" && (
          <Button
            variant="ghost"
            aria-label="Modifier la note"
            onClick={() => write(note.length)}
            className={HEAD_BUTTON}
          >
            Modifier
          </Button>
        )}
      </div>
      {note === "" ? (
        <button
          type="button"
          onClick={() => write(0)}
          className={`${BOX} flex cursor-text text-left text-muted-foreground`}
        >
          Ajouter une note
        </button>
      ) : (
        // Pressed with the mouse or the finger; the keyboard has the button.
        <div
          ref={reading}
          role="region"
          aria-label="Note"
          tabIndex={0}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a, button")) return;
            // Selecting a part of the note, to copy it, does not open it.
            if (window.getSelection()?.isCollapsed === false) return;
            write(endOfPressedLine(event, note));
          }}
          className={`${BOX} cursor-text`}
        >
          {markdown === null ? (
            <AsTyped note={note} />
          ) : (
            <markdown.NoteMarkdown
              note={note}
              onTask={(position, isDone) => {
                // What is on the screen may not be in the database yet.
                const isTicked = text.changeUnsaved((unsaved) =>
                  setTask(unsaved, note, position, isDone),
                );
                if (!isTicked) onTask(note, position, isDone);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

const AsTyped = ({ note }: { note: string }) => (
  <div className="whitespace-pre-wrap">
    {splitLinks(note).map(({ text, href }, index) =>
      href === undefined ? (
        text
      ) : (
        <NoteLink key={index} href={href}>
          {shortAddress(text)}
        </NoteLink>
      ),
    )}
  </div>
);

/** In its place on desktop; on mobile, the whole screen over the keyboard. */
function Writing({
  title,
  caret,
  value,
  onChange,
  onLeave,
}: {
  title: string;
  caret: number;
  value: string;
  onChange: (note: string) => void;
  onLeave: () => void;
}) {
  const place = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useAboveKeyboard(place);
  // In the press itself: iOS would not open its keyboard later.
  useLayoutEffect(() => {
    const element = field.current;
    if (element === null) return;
    element.setSelectionRange(caret, caret);
    element.focus();
    revealCaret(element);
    // The keyboard opens after that, and takes half of the field.
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => revealCaret(element));
    observer.observe(element);
    return () => observer.disconnect();
  }, [caret]);

  const ok = {
    // The field keeps the focus until the click: leaving it takes the button
    // away, and the click with it.
    onMouseDown: (event: MouseEvent) => event.preventDefault(),
    onClick: () => {
      const panel = place.current?.closest<HTMLElement>("[data-detail]");
      field.current?.blur();
      panel?.focus({ preventScroll: true });
    },
  };
  return (
    <div
      ref={place}
      data-writing
      className={`${PLACE} max-lg:fixed max-lg:inset-x-0 max-lg:top-[var(--above,0px)] max-lg:bottom-[var(--below,0px)] max-lg:h-auto max-lg:bg-background max-lg:px-[env(safe-area-inset-left)] max-lg:pt-[env(safe-area-inset-top)] max-lg:pb-0`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border py-1.5 pr-3 pl-4 lg:hidden">
        <div className="min-w-0">
          <h3 className={TITLE}>Note</h3>
          <p className="line-clamp-2 text-[0.8125rem]/4.5 wrap-anywhere text-muted-foreground">
            {title}
          </p>
        </div>
        <Button {...ok}>OK</Button>
      </div>
      <div className={`${HEAD} max-lg:hidden`}>
        <h3 className={TITLE}>Note</h3>
        <Button variant="ghost" {...ok} className={HEAD_BUTTON}>
          OK
          <Kbd aria-hidden="true">Échap</Kbd>
        </Button>
      </div>
      <textarea
        ref={field}
        aria-label="Note"
        placeholder="Ajouter une note"
        maxLength={NOTE_MAX_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onLeave}
        className={`${BOX} resize-none placeholder:text-muted-foreground placeholder:opacity-100 max-lg:rounded-none max-lg:border-0 max-lg:px-4 max-lg:py-3 max-lg:outline-none`}
      />
    </div>
  );
}
