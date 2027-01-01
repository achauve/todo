/**
 * The steps of a request and the line of each call, on their way to Sentry.
 * Its code registers itself (`./sentry`) when the environment gives a project
 * address; without one, the work runs as it is.
 */
import { observed } from "@/lib/monitoring/observed";

export type SpanValues = Record<string, string | number | undefined>;

export interface SpanStart {
  /** A name of the code: a route, or the text of a query. */
  name: string;
  op: "http.server" | "db";
  /** The trace of the device, for a request. */
  from?: { sentryTrace: string; baggage: string | null };
}

/** The line of a call (`./call-log`). */
export interface CallLine {
  level: "info" | "warn" | "error";
  route: string;
  status: number;
  ms: number;
  device?: string;
  [count: string]: string | number | undefined;
}

export interface Telemetry {
  span(start: SpanStart, run: () => Promise<unknown>): unknown;
  /** Numbers on the step under way. */
  describe(values: SpanValues): void;
  /** The end of a call: its line, and what waits leaves after the answer. */
  endCall(line: CallLine): void;
}

// On `globalThis`: see `./failure-report`.
const holder = globalThis as { todoTelemetry?: Telemetry };

export function setTelemetry(telemetry?: Telemetry): void {
  holder.todoTelemetry = telemetry;
}

export function inSpan<T>(
  start: SpanStart,
  work: () => Promise<T>,
): Promise<T> {
  return observed((run) => holder.todoTelemetry?.span(start, run), work);
}

function quietly(run: () => void): void {
  try {
    run();
  } catch {
    // Observing a call is never a reason to fail it.
  }
}

export const describeSpan = (values: SpanValues): void =>
  quietly(() => holder.todoTelemetry?.describe(values));

export const sendLine = (line: CallLine): void =>
  quietly(() => holder.todoTelemetry?.endCall(line));
