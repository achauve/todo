/**
 * What may leave for Sentry in a trace or a log, by the same rules as an error
 * (`./scrub`): both are rebuilt from a closed list of fields, made of numbers,
 * of names of the code and of paths.
 */
import type { Log } from "@sentry/nextjs";

import { METHODS, asRecord, scrubText, scrubUrl } from "./scrub";

type Fields = Record<string, unknown>;
type Value = string | number | boolean;

/** What a sync moved. Numbers only. */
export const SYNC_COUNTS = [
  "sent",
  "received",
  "applied",
  "conflicts",
  "rejected",
  "rows",
] as const;

export type SyncCounts = Partial<Record<(typeof SYNC_COUNTS)[number], number>>;

const MAX_NAME = 120;
const MAX_QUERY = 1000;
const MAX_MESSAGE = 300;

const matching = (pattern: RegExp) => (value: unknown) =>
  typeof value === "string" && pattern.test(value) ? value : undefined;
const finite = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const IDENTIFIER = matching(/^[\w$.@+/-]{1,64}$/);
const TRACE_ID = matching(/^[0-9a-f]{32}$/);
const SPAN_ID = matching(/^[0-9a-f]{16}$/);
export const DEVICE = matching(/^[0-9a-f]{8}$/);
export const ROUTE = matching(/^\/api(\/[a-z]+){1,3}$/);

type Rules = Record<string, (value: unknown) => Value | undefined>;

/** The values of `source` that the rules know and accept. */
function pick(source: Fields | undefined, rules: Rules): Record<string, Value> {
  const kept: Record<string, Value> = {};
  for (const [key, rule] of Object.entries(rules)) {
    const value = rule(source?.[key]);
    if (value !== undefined) kept[key] = value;
  }
  return kept;
}

const COUNT_RULES: Rules = Object.fromEntries(
  SYNC_COUNTS.map((name) => [name, finite]),
);

/**
 * The text of a query as the code wrote it, on one line: a value is a `$1`
 * there, and a text between quotes goes in case one was not.
 */
export const queryText = (text: string): string =>
  scrubText(text.replace(/'(?:[^']|'')*'?/g, "'?'").replace(/\s+/g, " "))
    .trim()
    .slice(0, MAX_QUERY);

/** The name of a span: an address in it is cut to its path. */
function spanName(name: unknown, op: unknown): string {
  if (typeof name !== "string") return "span";
  if (op === "db") return queryText(name);
  const [, method, address] = /^(?:([A-Z]+) )?(\S+)$/.exec(name) ?? [];
  if (address !== undefined && /[/:?#]/.test(address)) {
    const verb = METHODS.test(String(method)) ? `${method} ` : "";
    return `${verb}${scrubUrl(address)}`.slice(0, MAX_NAME);
  }
  return scrubText(name).slice(0, MAX_NAME);
}

/** The steps of a trace that say something of this application. */
const OP =
  /^(pageload|navigation(\.redirect)?|http\.(client|server)|browser(\.\w+)*|ui\.(action|long-task|long-animation-frame)|sync|db)$/;

const SPAN_DATA: Rules = {
  ...COUNT_RULES,
  "http.request.method": matching(METHODS),
  "http.response.status_code": finite,
  "db.response.returned_rows": finite,
};

const SPAN_IDS: Rules = {
  trace_id: TRACE_ID,
  span_id: SPAN_ID,
  parent_span_id: SPAN_ID,
};
const SPAN_FACTS: Rules = {
  op: matching(OP),
  origin: IDENTIFIER,
  status: matching(/^[a-z_]{1,40}$/),
};

/**
 * A step, or `null` for one that is not on the list. The pages that Next.js
 * loads ahead are dropped, as in the trail of actions.
 */
function cleanSpan(source: unknown): Fields | null {
  const span = asRecord(source);
  const data = asRecord(span?.data);
  if (!matching(OP)(span?.op) || data?.["http.request.prefetch"] === true) {
    return null;
  }
  return {
    ...pick(span, {
      ...SPAN_IDS,
      ...SPAN_FACTS,
      start_timestamp: finite,
      timestamp: finite,
    }),
    description: spanName(span?.description, span?.op),
    data: pick(data, SPAN_DATA),
  };
}

/** What the browser measured of a page load: numbers, and their unit. */
function cleanMeasurements(source: unknown): Fields {
  const kept: Fields = {};
  for (const [name, measure] of Object.entries(asRecord(source) ?? {})) {
    const { value, unit } = asRecord(measure) ?? {};
    if (!/^[a-z][a-z._-]{0,40}$/.test(name) || finite(value) === undefined) {
      continue;
    }
    kept[name] = { value, unit: matching(/^[a-z]{0,20}$/)(unit) ?? "" };
  }
  return kept;
}

/** What tells Sentry which trace an envelope is of. */
const SAMPLING: Rules = {
  trace_id: TRACE_ID,
  public_key: IDENTIFIER,
  release: IDENTIFIER,
  environment: IDENTIFIER,
  sample_rate: matching(/^[\d.]{1,20}$/),
  sampled: matching(/^(true|false)$/),
};

const TRANSACTION_FIELDS = [
  "event_id",
  "timestamp",
  "start_timestamp",
  "platform",
  "release",
  "environment",
  "sdk",
] as const;

/**
 * A trace, of the browser or of the server: its steps with their names, times
 * and numbers, the page as a path, and the short identifier of the device.
 * `null` for one that is not on the list.
 */
export function scrubTransaction<T extends object>(event: T): T | null {
  const source = event as Fields;
  const trace = asRecord(asRecord(source.contexts)?.trace);
  if (!matching(OP)(trace?.op)) return null;
  const clean: Fields = { type: "transaction" };
  for (const key of TRANSACTION_FIELDS) {
    if (source[key] !== undefined) clean[key] = source[key];
  }
  const { url } = asRecord(source.request) ?? {};
  const device = DEVICE(asRecord(source.user)?.id);
  const sampling = asRecord(
    asRecord(source.sdkProcessingMetadata)?.dynamicSamplingContext,
  );
  return {
    ...clean,
    transaction: spanName(source.transaction, trace?.op),
    contexts: {
      trace: {
        ...pick(trace, { ...SPAN_IDS, ...SPAN_FACTS }),
        data: pick(asRecord(trace?.data), SPAN_DATA),
      },
    },
    spans: (Array.isArray(source.spans) ? source.spans : [])
      .map(cleanSpan)
      .filter((span) => span !== null),
    ...(source.measurements !== undefined && {
      measurements: cleanMeasurements(source.measurements),
    }),
    ...(typeof url === "string" && { request: { url: scrubUrl(url) } }),
    ...(device !== undefined && { user: { id: device } }),
    ...(sampling !== undefined && {
      sdkProcessingMetadata: {
        dynamicSamplingContext: pick(sampling, SAMPLING),
      },
    }),
  } as T;
}

const LOG_DATA: Rules = {
  ...COUNT_RULES,
  route: ROUTE,
  status: finite,
  ms: finite,
  device: DEVICE,
  "user.id": DEVICE,
  "sentry.release": IDENTIFIER,
  "sentry.environment": IDENTIFIER,
  "sentry.sdk.name": IDENTIFIER,
  "sentry.sdk.version": IDENTIFIER,
  "sentry.trace.parent_span_id": SPAN_ID,
};

/** An attribute as the SDK holds it: bare, or `{ value, type }`. */
const bare = (value: unknown) => asRecord(value)?.value ?? value;

/** A log, of the browser or of the server: its sentence and its numbers. */
export function scrubLog(log: Log): Log {
  const attributes = Object.fromEntries(
    Object.entries(log.attributes ?? {}).map(([key, value]) => [
      key,
      bare(value),
    ]),
  );
  return {
    level: log.level,
    message: scrubText(String(log.message)).slice(0, MAX_MESSAGE),
    attributes: pick(attributes, LOG_DATA),
  };
}

/** What an argument of the console is, never what it says. */
function kindOf(value: unknown): string {
  if (value instanceof Error) {
    return /^\w{1,40}$/.test(value.name) ? value.name : "Error";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return `[${value === null ? "null" : typeof value}]`;
}

/**
 * A call of the console as one sentence: the one the code wrote, which comes
 * first, then the kind of each argument. A text, an object or the message of an
 * error may hold what the person wrote.
 */
export const consoleMessage = ([first, ...others]: readonly unknown[]) =>
  [
    typeof first === "string" ? scrubText(first) : kindOf(first),
    ...others.slice(0, 10).map(kindOf),
  ]
    .join(" ")
    .slice(0, MAX_MESSAGE);

/** What an envelope may carry beside logs: the rest has no rule here. */
const KEPT_ITEMS = ["event", "transaction", "client_report"];

type Item = [{ type?: string; item_count?: number }, unknown];

/** The lines of an item made after `since`, or `undefined` without any. */
function linesAfter([header, content]: Item, since: number): Item | undefined {
  const source = asRecord(content);
  const lines = Array.isArray(source?.items) ? source.items : [];
  const items = lines.filter((line) => {
    const { timestamp } = asRecord(line) ?? {};
    return typeof timestamp === "number" && timestamp * 1000 > since;
  });
  if (items.length === 0) return undefined;
  return [
    { ...header, item_count: items.length },
    { ...source, items },
  ];
}

/**
 * The envelope without what has no rule, nor the lines of the log made until
 * `since` (milliseconds since the epoch): the SDK holds them a few seconds,
 * and the device may have signed out meanwhile. `undefined` when all goes.
 */
export function keptItems<T extends object>(
  envelope: T,
  since: number,
): T | undefined {
  const [header, items] = envelope as unknown as [object, Item[]];
  const kept = items.flatMap((item) => {
    const { type = "" } = item[0];
    if (type !== "log") return KEPT_ITEMS.includes(type) ? [item] : [];
    const lines = linesAfter(item, since);
    return lines === undefined ? [] : [lines];
  });
  return kept.length === 0 ? undefined : ([header, kept] as unknown as T);
}
