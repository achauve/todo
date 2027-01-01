/**
 * What may leave for Sentry in an error. Sentry is an outside service: an
 * event, and the trail of actions before it, are built here from a closed list
 * of fields, and every text and address that stays goes through the functions
 * below.
 *
 * 1. No e-mail address, code, token, cookie, secret or variable.
 * 2. An address of a page is cut to its path: `?todo=` and `?id=` go.
 * 3. No body or header, no row of the local database, no value of a query.
 * 4. Nothing written in the application. The sentence of an error of the
 *    browser is kept, cleaned, except on the sign-in page, where a code and an
 *    address are typed. On the server, the message of an error is never read.
 *
 * Nothing here throws. Pure functions and types only: nothing of Sentry is
 * imported at run time.
 */
import type { Breadcrumb, ErrorEvent, StackFrame } from "@sentry/nextjs";

/** The sign-in page. */
export const SIGN_IN_PATH = "/connexion";

/** Placeholders written where something was removed. */
const EMAIL = "[email]";
const TOKEN = "[token]";
const SECRET = "[removed]";

/**
 * How much of a text is read at all. Every function below that rewrites a text
 * applies it before its patterns, so that the time it takes has a limit
 * whatever it is given.
 */
const MAX_INPUT = 2000;

/**
 * The start of a text too long to be read whole, without its last word: cut
 * in two, an address or a token would no longer be recognised.
 */
function boundedText(text: string): string {
  if (text.length <= MAX_INPUT) return text;
  const start = text.slice(0, MAX_INPUT);
  let end = start.length;
  while (end > 0 && !/\s/.test(start.charAt(end - 1))) end -= 1;
  return start.slice(0, end);
}

/** The same for an address: without its parameters, then its last segment. */
function boundedUrl(url: string): string {
  if (url.length <= MAX_INPUT) return url;
  const path = scrubScriptUrl(url);
  if (path.length <= MAX_INPUT) return path;
  return path.slice(0, path.lastIndexOf("/", MAX_INPUT - 1) + 1);
}

/**
 * An address reduced to its path: no origin, no `?` and no `#`; an address
 * that is not an `http(s)` one is `/`. What cannot be read as an address is
 * cut at the first `?` or `#`.
 */
export function scrubUrl(address: string): string {
  if (typeof address !== "string") return "/";
  const url = boundedUrl(address);
  try {
    const parsed = new URL(url, "http://path.invalid");
    // `data:`, `mailto:`, `blob:`, `javascript:`: what follows the scheme is
    // not a path, and may be the content itself.
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "/";
    return withoutAddresses(parsed.pathname) || "/";
  } catch {
    // What cannot be read as an address is cut at its parameters; one that
    // carries a user or a scheme is not a path at all.
    const path = scrubScriptUrl(url);
    if (path === "" || /^[a-z][a-z0-9+.-]*:\/\//i.test(path)) return "/";
    return withoutAddresses(path);
  }
}

/**
 * The e-mail addresses written in a text, plainly (`@`) or as in an address of
 * a page (`%40`), replaced. Each run of characters an address may hold is read
 * once, part by part between its `@`: one pattern for the whole address would
 * try again from every character of a long run.
 */
function withoutAddresses(text: string): string {
  return text.replace(ADDRESS_CHARACTERS, (run) => {
    const parts = run.split("@");
    const kept: string[] = [];
    let index = 0;
    while (index < parts.length) {
      const part = parts[index] ?? "";
      if (part !== "" && isDomain(parts[index + 1] ?? "")) {
        kept.push(EMAIL);
        index += 2;
      } else {
        // Something comes before the `%40`, and a domain after it.
        const at = part.indexOf("%40", 1);
        kept.push(at !== -1 && isDomain(part.slice(at + 3)) ? EMAIL : part);
        index += 1;
      }
    }
    return kept.join("@");
  });
}

/** Whether a dot stands between two characters: `example.test`. */
function isDomain(part: string): boolean {
  return part.slice(1, -1).includes(".");
}

/**
 * A script address without its parameters and fragment: it keeps its origin
 * and path, which source maps are looked up by.
 */
export function scrubScriptUrl(url: string): string {
  if (typeof url !== "string") return "";
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

// An address or a path with parameters runs to the next space or quote: a
// closing bracket may belong to the parameters (`?q=(maison)%20toit`).
const ADDRESS_IN_TEXT = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi;
// What an e-mail address is made of, its `@` included.
const ADDRESS_CHARACTERS = /[^\s<>"'()[\]]+/g;
const PATH_WITH_QUERY = /(\/[\w\-./%~]*)[?#][^\s"'<>]+/g;
// Parameters alone, without the path they belong to: `?todo=…`.
const LONE_QUERY = /[?#][\w.~%-]+=[^\s"'<>]*/g;
// A header holds several values: all of them go, to the end of the line.
const HEADER = /\b((?:set-)?cookie|authorization)["']?\s*[=:].*/gi;
const BEARER = /\b(bearer)\s+[^\s"',;]+/gi;
/** `name=value`, `name: value` or `"name": "value"`, for a name like this. */
const assigned = (name: string, flags: string) =>
  new RegExp(
    `\\b(${name})["']?\\s*[=:]\\s*(?:"[^"]*"?|'[^']*'?|[^\\s"'&;,]+)`,
    flags,
  );
const NAMED_SECRET = assigned(
  "[\\w-]*(?:token|jeton|secret|password|api[_-]?key)[\\w-]*",
  "gi",
);
const VARIABLE = assigned("[A-Z][A-Z\\d]*(?:_[A-Z\\d]+)+", "g");
// Not a name of the code or of Postgres: `idle_in_transaction_…`.
const LONG_RUN = /(?<![\w-])(?![a-z]+(?:_[a-z]+)+(?![\w-]))[\w-]{32,}/g;
// Chromium and Firefox, then WebKit.
const UNREAD_JSON = /is not valid JSON|JSON\.parse:|JSON Parse error/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A text of an error or of the trail of actions, cleaned: an e-mail address,
 * an address with its parameters, a named secret (`jeton=…`), a variable of the
 * environment and a string of 32 characters or more that looks like a token are
 * replaced. Browsers quote
 * the text they failed to read as JSON, which can be a draft: that sentence is
 * replaced whole.
 */
export function scrubText(text: string): string {
  if (typeof text !== "string") return "";
  if (UNREAD_JSON.test(text)) return "A text is not valid JSON";
  const addressesCut = boundedText(text)
    .replace(ADDRESS_IN_TEXT, (address) => scrubUrl(address))
    .replace(PATH_WITH_QUERY, "$1")
    .replace(LONE_QUERY, "");
  return withoutAddresses(addressesCut)
    .replace(HEADER, `$1=${SECRET}`)
    .replace(BEARER, `$1 ${SECRET}`)
    .replace(NAMED_SECRET, `$1=${SECRET}`)
    .replace(VARIABLE, `$1=${SECRET}`)
    .replace(LONG_RUN, (run) => (UUID.test(run) ? run : TOKEN));
}

/**
 * The selector of an element (`button.px-3 > span`): its tag and its classes.
 * The attributes between brackets (a title, a label, an `alt`) may hold a
 * text, and an `#id` may name a row: both go, and so does any
 * character a selector made of tags and classes does not need.
 */
export function selectorOnly(text: string): string {
  return withoutBrackets(text.slice(0, MAX_INPUT))
    .replace(/#[^\s.>:]*/g, "")
    .replace(/[^\w.:\-/> ]/g, "")
    .slice(0, 300);
}

/**
 * The text without what stands between brackets, brackets included, read once
 * from start to end. A bracket between quotes closes nothing; a quote that is
 * never closed is an ordinary character. What follows a bracket that is never
 * closed goes too: it is an attribute cut short.
 */
function withoutBrackets(text: string): string {
  let kept = "";
  let start = 0;
  for (;;) {
    const open = text.indexOf("[", start);
    if (open === -1) return kept + text.slice(start);
    kept += text.slice(start, open);
    start = afterBracket(text, open + 1);
  }
}

/** Where the text goes on after the bracket opened just before `from`. */
function afterBracket(text: string, from: number): number {
  let index = from;
  while (index < text.length) {
    const character = text.charAt(index);
    if (character === "]") return index + 1;
    const quoted = character === '"' || character === "'";
    const close = quoted ? text.indexOf(character, index + 1) : -1;
    index = (close === -1 ? index : close) + 1;
  }
  return text.length;
}

export const METHODS = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/;

/**
 * A step of the trail of actions, rebuilt from a closed list, or `null` to
 * drop it. A click or an input keeps the selector of its element, never its
 * text. A navigation keeps its two paths. A call to one of our routes keeps
 * its path, method and status: never a body or a header. The pages that
 * Next.js loads ahead would fill the trail: they are dropped, like the console
 * and whatever is not known here.
 */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  const { category = "", message, timestamp } = breadcrumb;
  const data = asRecord(breadcrumb.data) ?? {};
  const step = {
    category,
    ...(typeof timestamp === "number" && { timestamp }),
  };
  const path = (value: unknown) => scrubUrl(String(value ?? ""));
  if (category === "ui.click" || category === "ui.input") {
    return { ...step, message: selectorOnly(String(message ?? "")) };
  }
  if (category === "navigation") {
    return { ...step, data: { from: path(data.from), to: path(data.to) } };
  }
  const url = path(data.url);
  if (category !== "fetch" || !url.startsWith("/api/")) return null;
  const { method, status_code: status } = data;
  return {
    ...step,
    type: "http",
    data: {
      url,
      ...(METHODS.test(String(method)) && { method }),
      ...(typeof status === "number" && { status_code: status }),
    },
  };
}

/** Fields of an event kept as they are. */
const COPIED = [
  "event_id",
  "timestamp",
  "platform",
  "level",
  "release",
  "environment",
  "sdk",
  "debug_meta",
  "fingerprint",
] as const;

function copyFields(from: ErrorEvent, to: ErrorEvent): void {
  for (const key of COPIED) {
    if (from[key] !== undefined) Object.assign(to, { [key]: from[key] });
  }
}

/**
 * A frame of a stack, without the text of the source nor any value, and its
 * file without parameters.
 */
function cleanFrame(frame: StackFrame): StackFrame {
  const clean = { ...frame };
  delete clean.vars;
  delete clean.pre_context;
  delete clean.context_line;
  delete clean.post_context;
  if (typeof clean.filename === "string") {
    clean.filename = scrubScriptUrl(clean.filename);
  }
  if (typeof clean.abs_path === "string") {
    clean.abs_path = scrubScriptUrl(clean.abs_path);
  }
  return clean;
}

/** The errors of an event: type and stack, and their sentence if it may go. */
function cleanExceptions(
  event: ErrorEvent,
  keepsSentence: boolean,
): ErrorEvent["exception"] {
  return (
    event.exception?.values && {
      values: event.exception.values.map(
        ({ type, value, stacktrace, mechanism }) => ({
          ...(type === undefined ? {} : { type: scrubText(type) }),
          ...(keepsSentence && typeof value === "string"
            ? { value: scrubText(value) }
            : {}),
          ...(stacktrace?.frames === undefined
            ? {}
            : { stacktrace: { frames: stacktrace.frames.map(cleanFrame) } }),
          ...(mechanism === undefined
            ? {}
            : {
                mechanism: { type: mechanism.type, handled: mechanism.handled },
              }),
        }),
      ),
    }
  );
}

export interface BrowserScrubOptions {
  /** Whether the page is the sign-in page: its errors go without message. */
  onSignInScreen: boolean;
}

/** The trace the error happened on: two identifiers, nothing else. */
function traceOf(event: ErrorEvent): ErrorEvent["contexts"] {
  const trace = asRecord(event.contexts?.trace);
  return typeof trace?.trace_id === "string" &&
    /^[0-9a-f]{32}$/.test(trace.trace_id) &&
    typeof trace.span_id === "string" &&
    /^[0-9a-f]{16}$/.test(trace.span_id)
    ? { trace: { trace_id: trace.trace_id, span_id: trace.span_id } }
    : undefined;
}

/**
 * The event of the browser, rebuilt from a closed list of fields. The page
 * address is cut to its path; the request keeps nothing else (no header, no
 * cookie, no body); the user is the short identifier of the device; the extra
 * data is dropped.
 */
export function scrubBrowserEvent(
  event: ErrorEvent,
  options: BrowserScrubOptions,
): ErrorEvent {
  const clean: ErrorEvent = { type: undefined };
  copyFields(event, clean);
  if (typeof event.message === "string" && !options.onSignInScreen) {
    clean.message = scrubText(event.message);
  }
  if (typeof event.transaction === "string") {
    clean.transaction = scrubUrl(event.transaction);
  }
  const exception = cleanExceptions(event, !options.onSignInScreen);
  if (exception !== undefined) clean.exception = exception;
  if (typeof event.request?.url === "string") {
    clean.request = { url: scrubUrl(event.request.url) };
  }
  if (typeof event.user?.id === "string") clean.user = { id: event.user.id };
  const contexts = traceOf(event);
  if (contexts !== undefined) clean.contexts = contexts;
  if (event.breadcrumbs !== undefined) {
    clean.breadcrumbs = event.breadcrumbs
      .map(scrubBreadcrumb)
      .filter((breadcrumb): breadcrumb is Breadcrumb => breadcrumb !== null);
  }
  return clean;
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

/** The tag that marks an event built by the server's own entry point. */
export const REPORTED_TAG = "app.reported";

const SERVER_TAGS = ["route", REPORTED_TAG];

/**
 * The event of the server, rebuilt from a closed list of fields. The entry
 * point of the server (`src/server/observability/sentry.ts`) builds an event
 * whose message is a fixed sentence of the code and whose stack is the stack
 * of the error without its message. Any other event (an error that reached
 * Sentry by another way) loses its message: an error of the database says
 * which value it refused. No request, no header, no cookie, no host name, no
 * module list, no text of the source: the user is the short identifier of the
 * device the entry point put there.
 */
export function scrubServerEvent(event: ErrorEvent): ErrorEvent {
  const clean: ErrorEvent = { type: undefined };
  copyFields(event, clean);
  const ours = event.tags?.[REPORTED_TAG] === "1";
  const exception = cleanExceptions(event, ours);
  if (exception !== undefined) clean.exception = exception;
  if (event.tags !== undefined) {
    const tags: Record<string, string> = {};
    for (const key of SERVER_TAGS) {
      const value = event.tags[key];
      if (typeof value === "string") tags[key] = scrubText(value);
    }
    clean.tags = tags;
  }
  if (typeof event.user?.id === "string") clean.user = { id: event.user.id };
  const { error } = event.contexts ?? {};
  const contexts = {
    ...(ours && error !== undefined ? { error } : {}),
    ...traceOf(event),
  };
  if (Object.keys(contexts).length > 0) clean.contexts = contexts;
  return clean;
}
