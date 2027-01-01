/**
 * One line in the log for each call of each route, successes included. It is
 * made of the fields below only, numbers and short names: nothing of the
 * request or of the answer has a field to go in.
 */
import { AsyncLocalStorage } from "node:async_hooks";

import { SYNC_COUNTS, type SyncCounts } from "@/lib/monitoring/scrub-telemetry";

import { inSpan, sendLine, type CallLine } from "./telemetry";

export type ApiRoute =
  | "/api/sync/push"
  | "/api/sync/pull"
  | "/api/auth/request"
  | "/api/auth/verify"
  | "/api/auth/logout"
  | "/api/auth/devices"
  | "/api/auth/devices/disconnect";

/** What a route adds to its line. */
export interface CallFacts extends SyncCounts {
  /** See `shortSessionId`. */
  device?: string;
}

const calls = new AsyncLocalStorage<CallFacts>();

/** Adds to the line of the call under way, if any. */
export function noteCall(facts: CallFacts): void {
  const call = calls.getStore();
  if (call !== undefined) Object.assign(call, facts);
}

function lineOf(
  route: ApiRoute,
  status: number,
  ms: number,
  facts: CallFacts,
): CallLine {
  const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
  const line: CallLine = { level, route, status, ms: Math.round(ms) };
  if (facts.device !== undefined) line.device = facts.device;
  for (const name of SYNC_COUNTS) {
    if (facts[name] !== undefined) line[name] = facts[name];
  }
  return line;
}

/** The sentry-trace header of a page of ours: identifiers, nothing else. */
const TRACE_HEADER = /^[0-9a-f]{32}-[0-9a-f]{16}(-[01])?$/;

function traceOf(request: Request) {
  const sentryTrace = request.headers.get("sentry-trace");
  if (sentryTrace === null || !TRACE_HEADER.test(sentryTrace)) return undefined;
  return { sentryTrace, baggage: request.headers.get("baggage") };
}

/** The same route, with its line and its step in the trace of the device. */
export function withCallLog(
  route: ApiRoute,
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return (request) => {
    const startedAt = performance.now();
    const facts: CallFacts = {};
    const end = (status: number) => {
      const line = lineOf(route, status, performance.now() - startedAt, facts);
      console[line.level](JSON.stringify(line));
      sendLine(line);
    };
    return inSpan(
      { name: `POST ${route}`, op: "http.server", from: traceOf(request) },
      () =>
        calls.run(facts, async () => {
          let status = 500;
          try {
            const response = await handler(request);
            ({ status } = response);
            return response;
          } finally {
            end(status);
          }
        }),
    );
  };
}
