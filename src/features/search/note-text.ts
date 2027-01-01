import { splitLinks } from "@/features/detail/note-links";

/** A whole line that shows no text: a separator, the edge of a block of code. */
const NO_TEXT =
  /^[ \t]*(?:([-*_])(?:[ \t]*\1){2,}[ \t]*|(?:`{3,}|~{3,})[^`\n]*)$/gm;
/** What starts a line: quotes, then bullets with their box, or a heading. */
const START =
  /^[ \t]*(?:>[ \t]?)*(?:[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|#{1,6}[ \t]+)*/gm;
const LINK =
  /!?\[([^\][\n]*)\]\((https?:\/\/[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/gi;
/** One `*` between two letters or digits is part of the text: « 2*3*4 cm ». */
const PLAIN_STAR = /(?<=[\p{L}\p{N}])\*(?=[\p{L}\p{N}])/gu;
/** Two signs around a text, as `**` or `` ` ``; `_` only around whole words. */
const AROUND = [
  /(`+)(?!`)(.+?)(?<!`)\1(?!`)/g,
  /(~~)(?=\S)(.+?)(?<=\S)\1/g,
  /(\*\*)(?=\S)(.+?)(?<=\S)\1/g,
  /(\*)(?=[^\s*])(.+?)(?<=[^\s*])\1/g,
  /(?<![\p{L}\p{N}_])(_)(?=[^\s_])(.+?)(?<=[^\s_])\1(?![\p{L}\p{N}_])/gu,
];

/**
 * A note on one line, without the signs of the Markdown. It is close to what
 * the detail shows, which reads the Markdown for good: that code is only
 * loaded with the detail, too much for an excerpt.
 */
export function noteText(note: string): string {
  const addresses: string[] = [];
  // Kept aside: an address or a text may hold the same signs.
  const aside = (address: string) =>
    `\u0000${addresses.push(address) - 1}\u0000`;
  let text = note
    .replace(NO_TEXT, "")
    .replace(START, "")
    .replace(LINK, (_, label: string, address: string) => label || address);
  text = splitLinks(text)
    .map((part) => (part.href === undefined ? part.text : aside(part.text)))
    .join("")
    .replace(PLAIN_STAR, aside);
  for (const signs of AROUND) text = text.replace(signs, "$2");
  return text
    .replace(
      /\u0000(\d+)\u0000/g,
      (_, index: string) => addresses[Number(index)]!,
    )
    .replace(/\s+/g, " ")
    .trim();
}
