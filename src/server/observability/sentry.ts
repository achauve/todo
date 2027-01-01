/**
 * Sentry on the server, loaded by `src/instrumentation.ts` only when the
 * environment gives a project address. It wraps nothing and listens to
 * nothing: an error reaches it through `sendFailure` alone, a step or a line
 * through `./telemetry`, so that none is sent twice, nor with its message.
 */
import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";

import { REPORTED_TAG, scrubServerEvent } from "@/lib/monitoring/scrub";
import { scrubLog, scrubTransaction } from "@/lib/monitoring/scrub-telemetry";

import { describeError, stackFrameLines } from "./error-info";
import { setFailureReporter, type FailureReport } from "./failure-report";
import { setTelemetry, type Telemetry } from "./telemetry";

/**
 * They filter the errors, and name the files of the build. Not `Dedupe`: it
 * drops a failure like the one before, however long after.
 */
const KEPT_INTEGRATIONS = new Set([
  "EventFilters",
  "FunctionToString",
  "DistDirRewriteFrames",
]);

/** How long a sending waits for the network, at most. */
const FLUSH_TIMEOUT_MS = 2000;

/** The error to send: the sentence of the code, and the frames of `error`. */
function errorFor(what: string, name: string, error: unknown): Error {
  const made = new Error(what);
  made.name = name;
  const frames = error instanceof Error ? stackFrameLines(error) : [];
  made.stack = [`${name}: ${what}`, ...frames].join("\n");
  return made;
}

/**
 * Sends what waits once the answer has left: Vercel freezes the function then,
 * unless `after` holds it. Outside a request, the caller gets the promise.
 */
function flush(): Promise<void> | void {
  const send = async () => {
    await Sentry.flush(FLUSH_TIMEOUT_MS);
  };
  try {
    after(send);
  } catch {
    return send();
  }
}

function report({ what, error, route, device }: FailureReport) {
  Sentry.withScope((scope) => {
    scope.setTag(REPORTED_TAG, "1");
    if (route !== undefined) scope.setTag("route", route);
    if (device !== undefined) scope.setUser({ id: device });
    const { error: name, ...origin } = describeError(error);
    scope.setContext("error", { name, ...origin });
    Sentry.captureException(errorFor(what, name, error));
  });
  return flush();
}

const telemetry: Telemetry = {
  span({ name, op, from }, run) {
    const step = () => Sentry.startSpan({ name, op }, run);
    if (op === "db") return step();
    // A scope of its own: two requests at once each have their device.
    return Sentry.withIsolationScope(() =>
      from === undefined
        ? Sentry.startNewTrace(step)
        : Sentry.continueTrace({ ...from }, step),
    );
  },
  describe(values) {
    Sentry.getActiveSpan()?.setAttributes(values);
  },
  endCall({ level, ...line }) {
    const { route, status, ms, device, ...counts } = line;
    if (device !== undefined) Sentry.setUser({ id: device });
    const span = Sentry.getActiveSpan();
    span?.setAttributes(counts);
    if (span !== undefined) Sentry.setHttpStatus(span, status);
    Sentry.logger[level](`${route} ${status} ${ms} ms`, line);
    void flush();
  },
};

export function startServerMonitoring(dsn: string): void {
  Sentry.init({
    dsn,
    environment: "production",
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    traceLifecycle: "static",
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    integrations: (defaults) =>
      defaults.filter(({ name }) => KEPT_INTEGRATIONS.has(name)),
    beforeSend: (event) => scrubServerEvent(event),
    tracesSampleRate: 1,
    beforeSendTransaction: (event) => scrubTransaction(event),
    beforeSendLog: (log) => scrubLog(log),
  });
  setFailureReporter(report);
  setTelemetry(telemetry);
}
