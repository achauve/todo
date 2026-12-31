"use client";

import type { RefObject } from "react";

import type { DateMatch } from "@/lib/dates/parse-title-dates";

const TEXT =
  "col-start-1 row-start-1 min-w-0 py-2.75 text-[1.0625rem]/5.5 break-words whitespace-pre-wrap lg:py-2.25";

/**
 * The title, where the dates read are highlighted. A text field cannot mark a
 * part of its text: the same text lies behind it, unseen, and carries the
 * marks. It also gives the field its height, line after line.
 */
export function TitleField({
  value,
  matches,
  onChange,
  onSubmit,
  field,
}: {
  value: string;
  matches: readonly DateMatch[];
  onChange: (value: string) => void;
  onSubmit: () => void;
  field: RefObject<HTMLTextAreaElement | null>;
}) {
  return (
    <div className="grid min-w-0 flex-1">
      <div
        aria-hidden="true"
        className={`${TEXT} pointer-events-none text-transparent`}
      >
        {highlighted(value, matches)}
        {/* An empty last line has no height of its own. */}
        {"\u200b"}
      </div>
      <textarea
        ref={field}
        aria-label="Titre du todo"
        placeholder="Que faut-il faire ?"
        rows={1}
        autoComplete="off"
        enterKeyHint="send"
        value={value}
        // A title is one line: what is pasted becomes one.
        onChange={(event) =>
          onChange(event.target.value.replace(/\s*[\r\n]+\s*/g, " "))
        }
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          // Enter also ends the composition of an accent or of a word; Safari
          // says it with this code only.
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.preventDefault();
          if (!event.repeat) onSubmit();
        }}
        className={`${TEXT} relative size-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-muted-foreground`}
      />
    </div>
  );
}

function highlighted(value: string, matches: readonly DateMatch[]) {
  let from = 0;
  const parts = matches.map(({ start, end }) => {
    const before = value.slice(from, start);
    from = end;
    return [
      before,
      <mark
        key={start}
        className="rounded-sm bg-secondary text-transparent shadow-[0_0_0_2px_var(--secondary),0_4px_0_0_var(--foreground)]"
      >
        {value.slice(start, end)}
      </mark>,
    ];
  });
  return [...parts, value.slice(from)];
}
