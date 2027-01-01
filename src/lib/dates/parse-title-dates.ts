/**
 * Reads the dates written in French in the title of a todo: "appeler Paul
 * demain" is planned tomorrow and is called "appeler Paul". A pure function:
 * the current day is a parameter.
 *
 * A date is "planned on", unless "pour", "avant", "d'ici", "au plus tard" or
 * "échéance" makes it the due date. "Avant vendredi" is due on Friday itself.
 *
 * What is ambiguous, and how it is settled:
 * - A weekday is the next one, never today: "lundi" on a Monday is in 7 days.
 * - "Lundi prochain" is the Monday of the next calendar week (Monday to
 *   Sunday). On a Wednesday, "vendredi" is in 2 days, "vendredi prochain" in 9.
 * - "Semaine prochaine" is next Monday, as in the postpone menu. As a due date
 *   ("pour la semaine prochaine") the day is unclear: not recognised.
 * - "Le 12" is the next 12th, today included. "Le 31" skips the months that
 *   have no 31st.
 * - "12 mars" and "12/03" without a year: a day past for less than three months
 *   is not recognised, since the title probably speaks of that day ("signé le
 *   12 mars"). Past for longer, it is next year: "5 janvier" in December.
 * - A date with a year in the past, or that does not exist, is not recognised;
 *   nor is "29 février" when neither this year nor the next has one.
 * - A weekday that contradicts its date ("lundi 13 mars", a Tuesday) cancels
 *   both.
 * - "Dans 15 jours" is taken literally, not as two weeks. "Dans un mois" stops
 *   at the last day of a shorter month.
 * - Times are not read and stay in the title: "demain à 14h". A part of the day
 *   gets the article it needs: "dîner samedi soir" is called "dîner le soir".
 *
 * When in doubt, nothing is recognised:
 * - what a noun owns or a habit ("réunion du 12", "le pain de demain",
 *   "fermé le lundi", "Vendredi de Tournier"), and what is between quotes;
 * - what belongs to a sentence inside the title: after "que", "qui", "si",
 *   "quand", "où"… ("prévenir que je suis absent demain"), or before its subject or
 *   verb ("demain je suis absent", "le 25 mars est férié");
 * - what already took place: "le bug signalé lundi", "le devis signé le 12",
 *   for the usual participles only, "demain" being always to come;
 * - a part of next week, or all of it ("fin semaine prochaine");
 * - ranges and choices ("du 12 au 15 mars", "3 et 5 avril", "lundi ou mardi"),
 *   and two dates of the same kind;
 * - "le 12" followed by something it may count ("le 12 rue de la Paix");
 * - fractions: without "le", a year or a weekday, "12/03" needs its four
 *   digits ("1/2", "24/7" are not dates);
 * - short weekdays that may be words: alone, only "lun.", "ven." and "dim." are
 *   read, with their dot; before a date, "jeu.", "mer.", "mar." and "sam." need
 *   theirs ("la mer 25 mars");
 * - a title that would be left empty.
 */
import type { CivilDate } from "@/lib/model/civil-date";

import { addDays, addMonths, civilDate, weekdayOf } from "./civil-date";

export type DateKind = "planned" | "due";

export interface DateMatch {
  kind: DateKind;
  date: CivilDate;
  /** Position in the original text, as for `text.slice(start, end)`. */
  start: number;
  end: number;
  /** The words recognised, as typed. */
  text: string;
}

export interface ParsedTitle {
  /** The text without the words recognised. */
  title: string;
  plannedOn: CivilDate | null;
  dueOn: CivilDate | null;
  /** At most one match of each kind, in the order of the text. */
  matches: DateMatch[];
}

export interface ParseOptions {
  /** Expressions the person refused (`DateMatch.text`): left in the title. */
  ignored?: readonly string[];
}

const WEEKDAYS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

/** Index + 1 is the month. The first match wins: "juin" before "juil". */
const MONTHS = [
  /^jan/,
  /^fev/,
  /^mars/,
  /^avr/,
  /^mai/,
  /^juin/,
  /^juil/,
  /^aou/,
  /^sep/,
  /^oct/,
  /^nov/,
  /^dec/,
];

const NUMBERS: Record<string, number> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  quinze: 15,
};

// The patterns read folded text: lower case, no accent, plain spaces.
// "Payer la prochaine échéance demain": there, "échéance" is what is paid.
const DUE_LABEL = String.raw`(?<!(?<!\p{L})(?:la|une|cette|mon|notre|votre|chaque|premiere|prochaine|derniere|nouvelle) +)echeance(?: *:)?`;
const DUE = String.raw`(?:(?:pour|avant|d'ici(?: +(?:a|au))?|au plus tard|${DUE_LABEL}) +)`;
const WEEKDAY = String.raw`(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)`;
const WEEKDAY_OR_SHORT = String.raw`(?<weekday>${WEEKDAY}|(?:lun|ven|dim)\.?|(?:mar|mer|jeu|sam)\.)`;
const MONTH = String.raw`(?<month>janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|(?:janv?|fevr?|avr|juil|sept?|oct|nov|dec)\.?)`;
const DAY = String.raw`(?<day>1er|\d{1,2})`;
const NEXT = String.raw`(?:prochaine?|proch\.?)`;
const NEXT_WEEK = String.raw`(?:semaine|sem\.?) +${NEXT}`;

interface Context {
  today: CivilDate;
  kind: DateKind;
  /** Folded text around the match. */
  before: string;
  after: string;
  /** The text ends with something that is over: "le bug signalé". */
  tookPlace: boolean;
}

interface Rule {
  pattern: RegExp;
  /** The date, or null when the words must be left alone. */
  resolve: (
    groups: Record<string, string | undefined>,
    context: Context,
  ) => CivilDate | null;
}

function rule(pattern: string, resolve: Rule["resolve"]): Rule {
  return {
    // Whole words only: not in "après-demain", "demain.com" or "12/03/".
    pattern: new RegExp(
      String.raw`(?<![\p{L}\p{N}'_/@#.&+-])(?:${DUE}|dès +)?(?:${pattern})(?: +au plus tard)?(?![\p{L}\p{N}'_/@#&+%-]|[.,:][\p{L}\p{N}])`,
      "gu",
    ),
    resolve,
  };
}

const weekdayNumber = (name: string) => WEEKDAYS.indexOf(name.slice(0, 3)) + 1;

const dayNumber = (day: string) => Number(day.replace("er", ""));

/** Next day, after today, that is this weekday. */
function nextWeekday(today: CivilDate, weekday: number): CivilDate {
  return addDays(today, ((weekday - weekdayOf(today) + 6) % 7) + 1);
}

function weekdayOfNextWeek(today: CivilDate, weekday: number): CivilDate {
  return addDays(today, 7 - weekdayOf(today) + weekday);
}

/** Today or the first later day that has this number in its month. */
function nextDayOfMonth(today: CivilDate, day: number): CivilDate | null {
  const [year, month] = today.split("-").map(Number);
  // Two months in a row never both lack a 29th, a 30th or a 31st.
  for (let offset = 0; offset <= 2; offset++) {
    const date = civilDate(
      year + Math.floor((month - 1 + offset) / 12),
      ((month - 1 + offset) % 12) + 1,
      day,
    );
    if (date !== null && date >= today) return date;
  }
  return null;
}

function dayAndMonth(
  today: CivilDate,
  day: number,
  month: number,
  year?: string,
): CivilDate | null {
  const thisYear = Number(today.slice(0, 4));
  if (year === undefined) {
    // In January, "20 décembre" was a few weeks ago.
    const justPast = [thisYear - 1, thisYear].some((candidate) => {
      const date = civilDate(candidate, month, day);
      return date !== null && date < today && addMonths(date, 3) > today;
    });
    if (justPast) return null;
  }
  const years = year
    ? [Number(year.length === 2 ? `20${year}` : year)]
    : [thisYear, thisYear + 1];
  for (const candidate of years) {
    const date = civilDate(candidate, month, day);
    if (date !== null && date >= today) return date;
  }
  return null;
}

/** The date, unless the weekday written next to it says otherwise. */
function agreeing(date: CivilDate | null, weekday?: string): CivilDate | null {
  if (date === null || weekday === undefined) return date;
  return weekdayOf(date) === weekdayNumber(weekday) ? date : null;
}

/** What may follow "le 12" without being counted by it. */
const AFTER_DAY_NUMBER =
  /^ *(?:$|[,;:!?.…)]|(?:a|au|chez|avec|pour|avant|d'ici|matin|midi|soir|apres-midi)(?![\p{L}\p{N}]))/u;

/** "Vendredi de Tournier", "lundi dernier", but not "lundi de 14h à 15h". */
const NOT_A_COMING_WEEKDAY =
  /^ +(?:d'|(?:de(?! *\d)|du|des|dernier|passe|saint|gras|noir|en (?:huit|quinze))(?!\p{L}))/u;

/** "Mme Dimanche", "fermé le lundi". */
const NOT_A_WEEKDAY_AFTER = /(?<!\p{L})(?:le|mme|mlle|madame|m\.|mr) +$/u;

/**
 * "Signalé lundi", "reçu le 12": a day that is past, whatever comes next. Read
 * with the accents: "le livre", "la commande" and "la vue" are nouns.
 */
const TOOK_PLACE =
  /(?<!\p{L})(?:(?:achet|annonc|command|demand|dépos|discut|effectu|envoy|évoqu|livr|not|pay|publi|régl|remont|signal|sign|valid)ée?s?|émise?s?|reçue?s?|vus?)\s+$/u;

const RULES: Rule[] = [
  rule(String.raw`aujourd[' ]?hui|auj\.?|ajd`, (_, { today }) => today),
  rule("demain", (_, { today }) => addDays(today, 1)),
  rule("apres[ -]demain", (_, { today }) => addDays(today, 2)),
  rule(
    String.raw`(?:dans +|(?<=d'ici +(?:a +)?))(?<count>\d{1,3}|${Object.keys(NUMBERS).join("|")}) *(?<unit>jours?|j|semaines?|sem\.?|mois)(?! +(?:ouvr|et +demi))`,
    ({ count = "", unit = "" }, { today }) => {
      const amount = NUMBERS[count] ?? Number(count);
      if (amount === 0) return null;
      if (unit === "mois") return addMonths(today, amount);
      return addDays(today, unit.startsWith("s") ? amount * 7 : amount);
    },
  ),
  rule(`(?:la +)?${NEXT_WEEK}`, (_, { today, kind, before }) =>
    // "Préparer la semaine prochaine" is about that week, not done in it.
    // "Fin semaine prochaine" is not its Monday.
    kind === "due" ||
    /(?<!\p{L})(?:preparer|planifier|organiser|prevoir|anticiper|debut|milieu|courant|fin|toute|pendant|durant|dans|sur) +$/u.test(
      before,
    )
      ? null
      : weekdayOfNextWeek(today, 1),
  ),
  rule(
    String.raw`(?:ce +)?(?<weekday>${WEEKDAY}|(?:lun|ven|dim)\.)`,
    ({ weekday = "" }, { today, before, after, tookPlace }) =>
      NOT_A_WEEKDAY_AFTER.test(before) ||
      tookPlace ||
      NOT_A_COMING_WEEKDAY.test(after)
        ? null
        : nextWeekday(today, weekdayNumber(weekday)),
  ),
  rule(
    `(?<weekday>${WEEKDAY}) +(?:${NEXT}|(?:de +)?(?:la +)?${NEXT_WEEK})`,
    ({ weekday = "" }, { today }) =>
      weekdayOfNextWeek(today, weekdayNumber(weekday)),
  ),
  rule(
    // "Lundi 14 h" is a time.
    String.raw`(?:le +|(?:le +)?${WEEKDAY_OR_SHORT} +)${DAY}(?! *h(?:eures?)?(?!\p{L}))`,
    ({ weekday, day = "" }, { today, after, tookPlace }) =>
      AFTER_DAY_NUMBER.test(after) && !tookPlace
        ? agreeing(nextDayOfMonth(today, dayNumber(day)), weekday)
        : null,
  ),
  rule(
    String.raw`(?:le +)?(?:${WEEKDAY_OR_SHORT} +)?${DAY} +${MONTH}(?: +(?<year>\d{4}))?`,
    ({ weekday, day = "", month = "", year }, { today, after }) =>
      /^ +(?:dernier|passe)(?!\p{L})/u.test(after)
        ? null
        : agreeing(
            dayAndMonth(
              today,
              dayNumber(day),
              MONTHS.findIndex((name) => name.test(month)) + 1,
              year,
            ),
            weekday,
          ),
  ),
  rule(
    String.raw`(?<le>le +)?(?:${WEEKDAY_OR_SHORT} +)?(?<day>\d{1,2})/(?<month>\d{1,2})(?:/(?<year>\d{4}|\d{2}))?`,
    ({ le, weekday, day = "", month = "", year }, { today }) =>
      le || weekday || year || (day.length === 2 && month.length === 2)
        ? agreeing(
            dayAndMonth(today, Number(day), Number(month), year),
            weekday,
          )
        : null,
  ),
];

/** Words that make the date after them something else than a plan. */
const BLOCKED_BY =
  /(?<!\p{L})(?:de|du|des|depuis|apres|a|au|aux|entre|vers|sauf|hors|pas|ni|chaque|tous|les|un|une|mon|premier|dernier|prochain|jours?|semaines?|veille) +$/u;

/** A conjunction or a question word, up to the end of its clause. */
const IN_A_CLAUSE =
  /(?<!\p{L})(?:(?:(?:lors|puis)?que(?! +possible)|qui|quand|si(?! +(?:besoin|possible|necessaire))|comment|pourquoi|combien|où),? |(?:lors|puis)?qu'|s'ils? )[^,;:!?()]*$/u;

/** "Demain je suis absent", "le 25 mars est férié". */
const BEFORE_A_CLAUSE =
  /^ +(?:(?:je|tu|il|elle|on|nous|vous|ils|elles|est|sera|convient)(?!\p{L})|[jc]')/u;

/** "3 et 5 avril": the number before belongs to the date too. */
const BLOCKED_BY_NUMBER =
  /(?<![\p{L}\p{N}])\d{1,2}(?:er)? *(?:et|ou|puis|au|a|[,–—-]) +$/u;

const DUE_WORDS =
  /^(?:pour|avant|d'ici|au plus tard|echeance)(?!\p{L})|au plus tard$/u;

/** Words that another one hides once the accents are gone: "des", "ou". */
const KEEPS_ITS_ACCENT = /(?<!\p{L})(?:dès|où)(?!\p{L})/gu;

/** What a part of the day needs once its day is gone. */
const ARTICLES: [part: RegExp, article: string][] = [
  [/^(?:matin|soir)(?!\p{L})/u, "le "],
  [/^apres[ -]midi(?!\p{L})/u, "l’"],
  [/^midi(?!\p{L})/u, "à "],
];

/** Between two dates: a range or a choice. */
const LINKED = /^ *(?:et|ou|puis|au|a|[-–—→]) *$/;

export const QUOTED = /«[^»]*»|“[^”]*”|"[^"]*"/g;

/**
 * Lower case, without accents, with plain spaces, apostrophes and hyphens.
 * `origin[i]` is the position in the text of the folded character `i`: a letter
 * and its accent may be two characters in the text. `accented` is `folded` with
 * its accents, letter for letter.
 */
function fold(text: string): {
  folded: string;
  accented: string;
  origin: number[];
} {
  let folded = "";
  const origin: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (/\p{M}/u.test(char)) continue;
    const base = char.normalize("NFD")[0].toLowerCase();
    folded += /\s/.test(char)
      ? " "
      : /[’‘ʼ]/.test(char)
        ? "'"
        : /[\u2010\u2011]/.test(char)
          ? "-"
          : base.length === 1
            ? base
            : char;
    origin.push(index);
  }
  origin.push(text.length);
  // One letter for one, so the positions stand.
  const accented = origin
    .slice(0, -1)
    .map((start, index) => {
      const letter = text.slice(start, origin[index + 1]).normalize("NFC");
      return letter.length === 1 ? letter.toLowerCase() : folded[index];
    })
    .join("");
  for (const { index, 0: word } of accented.matchAll(KEEPS_ITS_ACCENT)) {
    folded = folded.slice(0, index) + word + folded.slice(index + word.length);
  }
  return { folded, accented, origin };
}

interface Candidate {
  kind: DateKind;
  /** Null when the words look like a date but must be left alone. */
  date: CivilDate | null;
  start: number;
  end: number;
}

/** Everything that looks like a date, without overlap, in order. */
function findCandidates(
  { folded, accented }: Pick<ReturnType<typeof fold>, "folded" | "accented">,
  today: CivilDate,
): Candidate[] {
  const quoted = [...folded.matchAll(QUOTED)].map(
    ({ index, 0: { length } }) => [index, index + length],
  );
  const found = RULES.flatMap(({ pattern, resolve }) =>
    [...folded.matchAll(pattern)].map((match): Candidate => {
      const start = match.index;
      const end = start + match[0].length;
      const kind = DUE_WORDS.test(match[0]) ? "due" : "planned";
      const before = folded.slice(0, start);
      const blocked =
        BLOCKED_BY.test(before) ||
        BLOCKED_BY_NUMBER.test(before) ||
        IN_A_CLAUSE.test(before) ||
        BEFORE_A_CLAUSE.test(folded.slice(end)) ||
        quoted.some(([from, to]) => start >= from && end <= to);
      const context = {
        today,
        kind,
        before,
        after: folded.slice(end),
        // A due date is always to come.
        tookPlace: kind !== "due" && TOOK_PLACE.test(accented.slice(0, start)),
      } as const;
      const date = blocked ? null : resolve(match.groups ?? {}, context);
      return { kind, date, start, end };
    }),
  ).sort((a, b) => a.start - b.start || b.end - a.end);

  const candidates: Candidate[] = [];
  for (const candidate of found) {
    const previous = candidates.at(-1);
    if (previous && candidate.start < previous.end) continue;
    if (previous && LINKED.test(folded.slice(previous.end, candidate.start))) {
      previous.date = null;
      candidate.date = null;
    }
    candidates.push(candidate);
  }
  return candidates;
}

function withArticle(rest: string): string {
  const { folded } = fold(rest);
  const [, article] = ARTICLES.find(([part]) => part.test(folded)) ?? [];
  return article === undefined ? rest : article + rest;
}

/** The text without these parts, and without the punctuation they leave. */
export function cleanTitle(
  text: string,
  matches: readonly Pick<DateMatch, "start" | "end">[],
): string {
  let title = text;
  for (const { start, end } of matches.toReversed()) {
    const before = title.slice(0, start).trimEnd();
    let after = title.slice(end);
    const rest = withArticle(after.trimStart());
    if (/^\s/.test(after)) after = ` ${rest}`;
    if (
      (/\($/.test(before) && rest.startsWith(")")) ||
      (/\[$/.test(before) && rest.startsWith("]"))
    ) {
      title = before.slice(0, -1).trimEnd() + after.slice(1);
    } else if (before === "") {
      // "Demain, appeler Paul": the capital of the sentence moves on,
      // not the one of "P1".
      const capital = /^\p{Lu}(?!\d)/u.test(title.slice(start));
      title = rest.replace(/^[,;:.–—-]\s*/, "");
      if (capital) title = title.replace(/^\p{L}/u, (c) => c.toUpperCase());
    } else if (rest === "" || /^[,;:.–—-]/.test(rest)) {
      title = before.replace(/\s*[,;:–—-]$/, "") + after;
    } else {
      title = before + after;
    }
  }
  return title.trim();
}

/** Reads the dates of `text`, on the day `today`. See the top of the file. */
export function parseTitleDates(
  text: string,
  today: CivilDate,
  { ignored = [] }: ParseOptions = {},
): ParsedTitle {
  const { folded, accented, origin } = fold(text);
  const refused = new Set(ignored.map((words) => fold(words).folded));

  const readable = findCandidates({ folded, accented }, today).flatMap(
    ({ kind, date, start, end }): DateMatch[] => {
      if (date === null || refused.has(folded.slice(start, end))) return [];
      const [from, to] = [origin[start], origin[end]];
      return [{ kind, date, start: from, end: to, text: text.slice(from, to) }];
    },
  );
  const matches = readable.filter(
    ({ kind }) => readable.filter((other) => other.kind === kind).length === 1,
  );

  const title = cleanTitle(text, matches);
  if (!/[\p{L}\p{N}]/u.test(title)) {
    return { title: text.trim(), plannedOn: null, dueOn: null, matches: [] };
  }
  const dateOf = (kind: DateKind) =>
    matches.find((match) => match.kind === kind)?.date ?? null;
  return { title, plannedOn: dateOf("planned"), dueOn: dateOf("due"), matches };
}
