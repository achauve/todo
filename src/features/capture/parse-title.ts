/**
 * Reads what a title says of its todo: its dates (`parseTitleDates`) and its
 * priority, `p0`, `p1` or `p2` in either case: "appeler Paul demain p1", or
 * "en priorité p1", whose words all go.
 *
 * As for a date, nothing is read when in doubt: what belongs to a noun ("la
 * liste des P1", "garé au P2"), what is between quotes, and two of them.
 */
import {
  cleanTitle,
  parseTitleDates,
  QUOTED,
  type DateMatch,
  type ParsedTitle as ParsedDates,
  type ParseOptions,
} from "@/lib/dates/parse-title-dates";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Priority } from "@/lib/model/schema";

export interface PriorityMatch {
  kind: "priority";
  priority: Priority;
  /** Position in the text, as for `DateMatch`. */
  start: number;
  end: number;
  /** The words, as typed. */
  text: string;
}

export type TitleMatch = DateMatch | PriorityMatch;

export interface ParsedTitle extends Omit<ParsedDates, "matches"> {
  priority: Priority | null;
  /** At most one match of each kind, in the order of the text. */
  matches: TitleMatch[];
}

/** Whole words only: not in "P10", "P1/P2", "p1.pdf" or "plan-p1". */
const PRIORITY =
  /(?<![\p{L}\p{N}'’_/@#.&+-])(?:(?:en\s+)?priorit(?:é|e\u0301?)\s+)?p[012](?![\p{L}\p{N}'’_/@#&+%-]|[.,:][\p{L}\p{N}])/giu;

const OWNED_BY =
  /(?<!\p{L})(?:de|du|des|le|la|les|un|une|ce|cette|ces|mon|ma|mes|chaque|tous|toutes|au|aux|en|et|ou|entre|sur|dans|vers|sans|avec) +$/iu;

/** The one that ends these words. */
const codeOf = (words: string) => words.slice(-2).toUpperCase() as Priority;

/** The only one of the title, if any. */
function findPriority(title: string): PriorityMatch | undefined {
  const found = [...title.matchAll(PRIORITY)];
  if (found.length !== 1) return undefined;
  const [{ index: start, 0: text }] = found;
  const end = start + text.length;
  const isQuoted = [...title.matchAll(QUOTED)].some(
    ({ index, 0: quote }) => start >= index && end <= index + quote.length,
  );
  if (isQuoted || OWNED_BY.test(title.slice(0, start))) return undefined;
  const priority = codeOf(text);
  return { kind: "priority", priority, start, end, text };
}

/** The same text, at the same positions, where this word is not read. */
const without = (text: string, { start, end }: PriorityMatch): string =>
  text.slice(0, start) + " ".repeat(end - start) + text.slice(end);

export function parseTitle(
  text: string,
  today: CivilDate,
  options: ParseOptions = {},
): ParsedTitle {
  const found = findPriority(text);
  if (found === undefined) {
    return { ...parseTitleDates(text, today, options), priority: null };
  }
  // The dates are read as if the word was not there, even once it is refused:
  // "le 12 p1" is the 12th.
  const dates = parseTitleDates(without(text, found), today, options);
  // "Avant p1 vendredi": these words are not a date any more.
  if (
    dates.matches.some(
      ({ start, end }) => start < found.end && end > found.start,
    )
  ) {
    return { ...parseTitleDates(text, today, options), priority: null };
  }
  const isRefused = options.ignored?.some(
    (words) => codeOf(words) === found.priority,
  );
  const matches = [...dates.matches, found].sort((a, b) => a.start - b.start);
  const title = cleanTitle(text, matches);
  // A title that would be left empty: the word is the title.
  if (isRefused || !/[\p{L}\p{N}]/u.test(title)) {
    return { ...dates, title: cleanTitle(text, dates.matches), priority: null };
  }
  return { ...dates, title, priority: found.priority, matches };
}
