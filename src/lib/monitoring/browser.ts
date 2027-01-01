/**
 * Sentry in the browser: the errors nobody caught, the promises rejected, the
 * screens that could not be shown, and the trail of actions before them; the
 * traces of the page loads, the navigations, the gestures and the syncs; the
 * console and the syncs as logs. No replay, no session tracking.
 *
 * A chunk of its own: `src/instrumentation-client.ts` loads it only when the
 * environment gives a project address. The service worker precaches it with
 * the rest of the build, so that it starts offline too.
 */
import * as Sentry from "@sentry/nextjs";

import { followDevice } from "./follow-device";
import { attachMonitor, lastForgetAt, type Monitor } from "./identity";
import {
  SIGN_IN_PATH,
  scrubBreadcrumb,
  scrubBrowserEvent,
  scrubUrl,
} from "./scrub";
import { keptItems, scrubLog, scrubTransaction } from "./scrub-telemetry";
import { watchConsole } from "./watch-console";

/** The integrations kept among the defaults: errors and their causes only. */
const KEPT_INTEGRATIONS = new Set([
  "EventFilters",
  "FunctionToString",
  "BrowserApiErrors",
  "GlobalHandlers",
  "LinkedErrors",
  "Dedupe",
  // Names the files of the build as the source maps know them.
  "NextjsClientStackFrameNormalization",
]);

/** The offline queue holds at most this many errors. */
const MAX_QUEUED = 20;

const offlineTransport = Sentry.makeBrowserOfflineTransport(
  Sentry.makeFetchTransport,
);

type Transport = typeof offlineTransport;

const holdsAnError = ([, items]: Parameters<
  ReturnType<Transport>["send"]
>[0]): boolean => items.some(([{ type }]) => type === "event");

/**
 * Errors met offline wait in IndexedDB, in a database of their own, and leave
 * when the network is back. One that was being sent during a sign-out is not
 * put back: the SDK dates an envelope when it is made, and again each time it
 * leaves the queue, which the sign-out empties. Traces and logs do not wait:
 * they would push the errors out of the queue.
 */
const makeTransport: Transport = (options) => {
  const transport = offlineTransport({
    ...options,
    maxQueueSize: MAX_QUEUED,
    flushAtStartup: true,
    shouldStore: (envelope) =>
      holdsAnError(envelope) &&
      Date.parse(String(envelope[0].sent_at)) > lastForgetAt(),
  });
  return {
    ...transport,
    send: async (envelope) => {
      // Signed out: no line of the log, whenever it was made.
      const kept = keptItems(envelope, isSignedIn ? lastForgetAt() : Infinity);
      return kept === undefined ? {} : transport.send(kept);
    },
  };
};

const onSignInScreen = () =>
  scrubUrl(window.location.pathname) === SIGN_IN_PATH;

type Span = ReturnType<typeof Sentry.startInactiveSpan>;

/** Whether a device is signed in: no trace and no log leaves otherwise. */
let isSignedIn = false;
/** The last gesture no sync has sent yet: the next ones join its trace. */
let waitingGesture: Span | undefined;
let currentSync: Span | undefined;

/**
 * A step at the top of a trace: that of `previous`, or a new one. It is never
 * the active step of the page: what runs at the same time has nothing to do
 * with it.
 */
function startStep(
  options: { name: string; op: string; startTime?: number },
  previous: Span | undefined,
): Span {
  return previous === undefined
    ? Sentry.startNewTrace(() => Sentry.startInactiveSpan(options))
    : Sentry.startInactiveSpan({
        ...options,
        parentSpan: previous,
        forceTransaction: true,
      });
}

const monitor: Monitor = {
  identify(device) {
    isSignedIn = true;
    Sentry.setUser({ id: device });
  },
  forget() {
    isSignedIn = false;
    waitingGesture = undefined;
    Sentry.setUser(null);
    Sentry.getCurrentScope().clearBreadcrumbs();
    Sentry.getIsolationScope().clearBreadcrumbs();
  },
  report(error) {
    Sentry.captureException(error);
  },
  navigate(url, type) {
    Sentry.captureRouterTransitionStart(url, type);
  },
  gesture(name, startedAt) {
    const step = startStep(
      { name, op: "ui.action", startTime: startedAt / 1000 },
      waitingGesture,
    );
    step.end();
    waitingGesture ??= step;
  },
  async sync(run) {
    const step = startStep({ name: "sync", op: "sync" }, waitingGesture);
    waitingGesture = undefined;
    currentSync = step;
    try {
      const counts = await run();
      step.setAttributes(counts);
      if (Object.values(counts).some((count) => count > 0)) {
        Sentry.withActiveSpan(step, () => {
          Sentry.logger.info("Sync done", counts);
        });
      }
    } catch {
      step.setStatus({ code: 2, message: "internal_error" });
    } finally {
      currentSync = undefined;
      step.end();
    }
  },
  inSync(send) {
    // `send` returns nothing: the step is active while the request starts, not
    // until its answer.
    if (currentSync !== undefined) Sentry.withActiveSpan(currentSync, send);
  },
};

/** Starts Sentry. Does nothing without a project address. */
export function startBrowserMonitoring(): void {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: "production",
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    integrations: (defaults) => [
      ...defaults.filter(({ name }) => KEPT_INTEGRATIONS.has(name)),
      Sentry.breadcrumbsIntegration({
        // An attribute (a title, a label) may hold what the person wrote.
        dom: {
          maskAttribute: (key, value) => (key === "class" ? value : ""),
        },
        fetch: true,
        history: true,
        xhr: false,
        sentry: false,
      }),
      Sentry.browserTracingIntegration({
        // Its steps are not on the list of what leaves (`scrubTransaction`).
        enableInp: false,
        linkPreviousTrace: "off",
      }),
    ],
    tracesSampleRate: 1,
    traceLifecycle: "static",
    // The identifiers of the trace go to our own routes, and nowhere else.
    tracePropagationTargets: [/^\/api\//],
    beforeSendTransaction: (event) => {
      const isPrivate =
        !isSignedIn ||
        (event.start_timestamp ?? 0) * 1000 <= lastForgetAt() ||
        scrubUrl(event.transaction ?? "") === SIGN_IN_PATH;
      return isPrivate ? null : scrubTransaction(event);
    },
    beforeSendLog: (log) =>
      isSignedIn && !onSignInScreen() ? scrubLog(log) : null,
    maxBreadcrumbs: 30,
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    beforeSend: (event) =>
      scrubBrowserEvent(
        { ...event, request: { url: window.location.pathname } },
        { onSignInScreen: onSignInScreen() },
      ),
    transport: makeTransport,
  });
  watchConsole((level, message) => Sentry.logger[level](message));
  attachMonitor(monitor);
  followDevice();
}
