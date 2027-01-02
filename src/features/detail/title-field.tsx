"use client";

import { TITLE_MAX_LENGTH } from "@/lib/model/schema";

import { useSavedText } from "./use-saved-text";

/** The title, written in place. Left empty, it takes its last value back. */
export function TitleField({
  title,
  onType,
  onSave,
}: {
  title: string;
  /** At each key. */
  onType: (title: string) => void;
  onSave: (title: string) => void;
}) {
  const text = useSavedText(title, {
    keep: onType,
    save: (next) => {
      if (next.trim() !== "") onSave(next);
    },
  });
  return (
    <textarea
      aria-label="Titre"
      rows={1}
      autoComplete="off"
      enterKeyHint="done"
      maxLength={TITLE_MAX_LENGTH}
      value={text.value}
      // A title is one line: what is pasted becomes one.
      onChange={(event) =>
        text.change(event.target.value.replace(/\s*[\r\n]+\s*/g, " "))
      }
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
      onBlur={text.finish}
      className="block field-sizing-content w-full resize-none bg-transparent px-4 pt-1 pb-3 text-xl/6.5 font-semibold tracking-tight wrap-anywhere -outline-offset-2 lg:text-lg/6"
    />
  );
}
