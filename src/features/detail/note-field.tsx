"use client";

import { useId, useState } from "react";

import { NOTE_MAX_LENGTH } from "@/lib/model/schema";

import { splitLinks } from "./note-links";
import { useSavedText } from "./use-saved-text";

const LABEL = "mb-1.5 block text-sm font-semibold";

/** Read, its links open; pressed anywhere else, it is written. */
export function NoteField({
  note,
  onSave,
}: {
  note: string;
  onSave: (note: string) => void;
}) {
  const id = useId();
  const [isWriting, setIsWriting] = useState(false);
  const text = useSavedText(note, onSave);
  if (isWriting) {
    return (
      <div className="p-4">
        <label htmlFor={id} className={LABEL}>
          Note
        </label>
        <textarea
          id={id}
          autoFocus
          rows={7}
          maxLength={NOTE_MAX_LENGTH}
          value={text.value}
          onChange={(event) => text.change(event.target.value)}
          onFocus={({ target }) =>
            target.setSelectionRange(target.value.length, target.value.length)
          }
          onBlur={() => {
            text.finish();
            setIsWriting(false);
          }}
          className="block field-sizing-content min-h-44 w-full rounded-md border border-input bg-background px-3 py-2.5 wrap-anywhere"
        />
      </div>
    );
  }
  return (
    <div className="p-4">
      <h3 className={LABEL}>Note</h3>
      {note === "" ? null : (
        // For the mouse and the finger; the keyboard has the button.
        <div
          onClick={(event) => {
            const isLink = (event.target as HTMLElement).closest("a") !== null;
            // Selecting a part of the note, to copy it, does not open it.
            if (isLink || window.getSelection()?.isCollapsed === false) return;
            setIsWriting(true);
          }}
          className="min-h-11 cursor-text wrap-anywhere whitespace-pre-wrap"
        >
          {splitLinks(note).map(({ text: part, href }, index) =>
            href === undefined ? (
              part
            ) : (
              <a
                key={index}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-3 max-lg:-my-2 max-lg:inline-block max-lg:py-2.5"
              >
                {part.replace(/^https?:\/\//i, "")}
                <span className="sr-only"> (nouvel onglet)</span>
              </a>
            ),
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => setIsWriting(true)}
        className={
          note === ""
            ? "-mt-2.5 min-h-11 w-full text-left text-muted-foreground lg:-mt-1.5 lg:min-h-8"
            : "sr-only focus-visible:not-sr-only focus-visible:min-h-8 focus-visible:underline"
        }
      >
        {note === "" ? "Ajouter une note" : "Modifier la note"}
      </button>
    </div>
  );
}
