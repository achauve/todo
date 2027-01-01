export type NotePart = { text: string; href?: string };

const ADDRESS = /https?:\/\/[^\s<>"«»]+/gi;
/** Ends a sentence more often than an address. */
const TRAILING = /[.,;:!?'’…*_]$/;

const count = (text: string, char: string) => text.split(char).length - 1;

/** « (voir https://example.com) »: the bracket closes the sentence. */
function trimmed(address: string): string {
  let end = address;
  for (;;) {
    const isOutside =
      TRAILING.test(end) ||
      (end.endsWith(")") && count(end, ")") > count(end, "(")) ||
      (end.endsWith("]") && count(end, "]") > count(end, "["));
    if (!isOutside) return end;
    end = end.slice(0, -1);
  }
}

/**
 * Cuts a note into texts and links. Only an address written with `http` or
 * `https` becomes one: nothing else in a note can be opened. Put end to end,
 * the parts give the note back.
 */
export function splitLinks(note: string): NotePart[] {
  const parts: NotePart[] = [];
  let from = 0;
  for (const { 0: found, index } of note.matchAll(ADDRESS)) {
    const text = trimmed(found);
    if (!URL.canParse(text)) continue;
    if (index > from) parts.push({ text: note.slice(from, index) });
    parts.push({ text, href: new URL(text).href });
    from = index + text.length;
  }
  if (from < note.length) parts.push({ text: note.slice(from) });
  return parts;
}
