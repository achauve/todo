/**
 * Sentry in the browser: the errors nobody caught, the promises rejected, the
 * screens that could not be shown, and the trail of actions before them. No
 * replay, no session tracking, no console.
 *
 * A chunk of its own: `src/instrumentation-client.ts` loads it only when the
 * environment gives a project address. The service worker precaches it with
 * the rest of the build, so that it starts offline too.
 */
import * as Sentry from "@sentry/nextjs";

import { followDevice } from "./follow-device";
import { attachMonitor, lastForgetAt } from "./identity";
import {
  SIGN_IN_PATH,
  scrubBreadcrumb,
  scrubBrowserEvent,
  scrubUrl,
} from "./scrub";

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

/**
 * Errors met offline wait in IndexedDB, in a database of their own, and leave
 * when the network is back. One that was being sent during a sign-out is not
 * put back: the SDK dates an envelope when it is made, and again each time it
 * leaves the queue, which the sign-out empties.
 */
const makeTransport: Transport = (options) =>
  offlineTransport({
    ...options,
    maxQueueSize: MAX_QUEUED,
    flushAtStartup: true,
    shouldStore: ([{ sent_at }]) =>
      Date.parse(String(sent_at)) > lastForgetAt(),
  });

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
    ],
    maxBreadcrumbs: 30,
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    beforeSend: (event) => {
      const page = scrubUrl(window.location.pathname);
      return scrubBrowserEvent(
        { ...event, request: { url: page } },
        { onSignInScreen: page === SIGN_IN_PATH },
      );
    },
    transport: makeTransport,
  });
  attachMonitor({
    identify: (device) => Sentry.setUser({ id: device }),
    forget: () => {
      Sentry.setUser(null);
      Sentry.getCurrentScope().clearBreadcrumbs();
      Sentry.getIsolationScope().clearBreadcrumbs();
    },
    report: (error) => {
      Sentry.captureException(error);
    },
  });
  followDevice();
}
