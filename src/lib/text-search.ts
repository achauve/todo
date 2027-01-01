/** Finds words in texts, whatever their accents and capitals. */

/** From `start` to `end`, excluded, in the text as it is written. */
export interface TextRange {
  start: number;
  end: number;
}

export interface SearchableText {
  text: string;
  /** Without accents nor capitals. */
  folded: string;
  /** Where each character of `folded` comes from in `text`. */
  origins: number[];
}

const LETTERS: Record<string, string> = { œ: "oe", æ: "ae", "’": "'" };

const foldLetter = (letter: string) =>
  letter
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[œæ’]/g, (found) => LETTERS[found]!);

export function searchable(text: string): SearchableText {
  let folded = "";
  let position = 0;
  const origins: number[] = [];
  for (const letter of text) {
    for (const unit of foldLetter(letter).split("")) {
      folded += unit;
      origins.push(position);
    }
    position += letter.length;
  }
  origins.push(text.length);
  return { text, folded, origins };
}

/** The words of a query, ready to compare. */
export const wordsOf = (query: string): string[] => [
  ...new Set(searchable(query).folded.split(/\s+/).filter(Boolean)),
];

/** Where the words are, in order, those that touch joined together. */
export function findWords(
  { folded, origins }: SearchableText,
  words: readonly string[],
): TextRange[] {
  const found: TextRange[] = [];
  for (const word of words) {
    let index = folded.indexOf(word);
    for (; index !== -1; index = folded.indexOf(word, index + word.length)) {
      let end = index + word.length;
      // Half of « œ » marks the whole letter.
      while (origins[end] === origins[end - 1]) end++;
      found.push({ start: origins[index]!, end: origins[end]! });
    }
  }
  found.sort((a, b) => a.start - b.start);
  const joined: TextRange[] = [];
  for (const range of found) {
    const last = joined.at(-1);
    if (last !== undefined && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      joined.push({ ...range });
    }
  }
  return joined;
}
