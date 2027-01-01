import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  forgetMonitoring,
  identifyDevice,
  noteGesture,
  observeSync,
  requestInSync,
} from "./identity";

// Node cannot load the browser build of the SDK: a recorder takes its place.
// What is checked is what this application asks of it.
const sentry = vi.hoisted(() => {
  const scope = { clearBreadcrumbs: vi.fn() };
  const newStep = (options: object) => ({
    options,
    end: vi.fn(),
    setAttributes: vi.fn(),
    setStatus: vi.fn(),
  });
  return {
    browserTracingIntegration: vi.fn((options: object) => ({
      name: "BrowserTracing",
      options,
    })),
    startNewTrace: vi.fn((run: () => unknown) => run()),
    startInactiveSpan: vi.fn(newStep),
    withActiveSpan: vi.fn((_step: unknown, run: () => unknown) => run()),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    init: vi.fn(),
    setUser: vi.fn(),
    captureException: vi.fn(),
    breadcrumbsIntegration: vi.fn((options: object) => ({
      name: "Breadcrumbs",
      options,
    })),
    makeFetchTransport: vi.fn(),
    sent: vi.fn<(envelope: object) => Promise<object>>(async () => ({})),
    makeBrowserOfflineTransport: () => (options: object) => ({
      ...options,
      send: sentry.sent,
    }),
    getCurrentScope: () => scope,
    getIsolationScope: () => scope,
  };
});
vi.mock("@sentry/nextjs", () => sentry);
vi.mock("./watch-console", () => ({ watchConsole: vi.fn() }));
const followDevice = vi.hoisted(() => vi.fn());
vi.mock("./follow-device", () => ({ followDevice }));

interface Options {
  dataCollection: object;
  integrations: (defaults: { name: string }[]) => { name: string }[];
  beforeSend: (event: object) => Record<string, unknown>;
  beforeSendTransaction: (event: object) => object | null;
  beforeSendLog: (log: object) => object | null;
  tracePropagationTargets: RegExp[];
  transport: (options: object) => {
    maxQueueSize: number;
    flushAtStartup: boolean;
    send: (envelope: object) => Promise<object>;
    shouldStore: (
      envelope: [{ sent_at?: string }, [{ type: string }, object][]],
    ) => boolean;
  };
}

const DSN = "https://key@o0.ingest.example.test/1";
const ERROR = {
  exception: { values: [{ type: "Error", value: "It failed with 123456" }] },
};

async function start(): Promise<Options> {
  const { startBrowserMonitoring } = await import("./browser");
  startBrowserMonitoring();
  return sentry.init.mock.calls[0]?.[0] as Options;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("starts nothing without a project address", async () => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
  await start();
  expect(sentry.init).not.toHaveBeenCalled();
  expect(followDevice).not.toHaveBeenCalled();
});

it("keeps the integrations on its list, and for no personal data", async () => {
  const options = await start();
  expect(options.dataCollection).toEqual({
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
  });
  const kept = options.integrations(
    [
      "EventFilters",
      "FunctionToString",
      "BrowserApiErrors",
      "Breadcrumbs",
      "Console",
      "GlobalHandlers",
      "LinkedErrors",
      "Dedupe",
      "HttpContext",
      "CultureContext",
      "BrowserSession",
      "BrowserTracing",
      "NextjsClientStackFrameNormalization",
    ].map((name) => ({ name })),
  );
  expect(kept.map(({ name }) => name)).toEqual([
    "EventFilters",
    "FunctionToString",
    "BrowserApiErrors",
    "GlobalHandlers",
    "LinkedErrors",
    "Dedupe",
    "NextjsClientStackFrameNormalization",
    "Breadcrumbs",
    "BrowserTracing",
  ]);
  const { dom } = sentry.breadcrumbsIntegration.mock.calls[0]![0] as {
    dom: { maskAttribute: (key: string, value: string) => string };
  };
  expect(dom.maskAttribute("class", "px-3")).toBe("px-3");
  expect(dom.maskAttribute("title", "Rapport")).toBe("");
});

it("names the page by its path, and says nothing of an error while signing in", async () => {
  const { beforeSend } = await start();
  window.history.replaceState(null, "", "/projets?id=abc&todo=def#x");
  expect(beforeSend(ERROR)).toMatchObject({
    request: { url: "/projets" },
    ...ERROR,
  });

  window.history.replaceState(null, "", "/connexion");
  const event = beforeSend(ERROR);
  expect(event).toMatchObject({ request: { url: "/connexion" } });
  expect(JSON.stringify(event)).not.toContain("123456");
});

describe("the offline queue", () => {
  const at = (
    time: number,
    type = "event",
  ): [{ sent_at: string }, [{ type: string }, object][]] => [
    { sent_at: new Date(time).toISOString() },
    [[{ type }, {}]],
  ];

  it("keeps the last errors, and sends them at the next start", async () => {
    const transport = (await start()).transport({});
    expect(transport).toMatchObject({ maxQueueSize: 20, flushAtStartup: true });
    expect(transport.shouldStore(at(Date.now()))).toBe(true);
    expect(transport.shouldStore(at(Date.now(), "transaction"))).toBe(false);
    expect(transport.shouldStore(at(Date.now(), "log"))).toBe(false);
  });

  it("takes back nothing from before a sign-out, and everything after", async () => {
    const { shouldStore } = (await start()).transport({});
    const before = Date.now();
    await forgetMonitoring();
    expect(shouldStore(at(before))).toBe(false);
    expect(shouldStore(at(Date.now() + 1000))).toBe(true);
  });
});

describe("the traces and the logs", () => {
  const LOG = { level: "info", message: "Sync done", attributes: {} };
  const traceOf = (startedAt: number, transaction = "/projets") => ({
    type: "transaction",
    transaction,
    start_timestamp: startedAt / 1000,
    contexts: { trace: { op: "pageload" } },
  });

  it("leave only while a device is signed in", async () => {
    await forgetMonitoring();
    const { beforeSendTransaction, beforeSendLog } = await start();
    const later = () => traceOf(Date.now() + 1000);
    expect(beforeSendTransaction(later())).toBeNull();
    expect(beforeSendLog(LOG)).toBeNull();

    identifyDevice("3fa9c1d2");
    expect(beforeSendTransaction(later())).not.toBeNull();
    expect(beforeSendLog(LOG)).toEqual(LOG);

    await forgetMonitoring();
    expect(beforeSendTransaction(later())).toBeNull();
    expect(beforeSendLog(LOG)).toBeNull();
  });

  it("say nothing from before a sign-out, nor of the sign-in page", async () => {
    const { beforeSendTransaction, beforeSendLog } = await start();
    const before = Date.now() - 1000;
    await forgetMonitoring();
    identifyDevice("3fa9c1d2");
    expect(beforeSendTransaction(traceOf(before))).toBeNull();
    const later = Date.now() + 1000;
    expect(beforeSendTransaction(traceOf(later, "/connexion"))).toBeNull();
    window.history.replaceState(null, "", "/connexion");
    expect(beforeSendLog(LOG)).toBeNull();
  });

  it("do not leave after a sign-out when they were made before", async () => {
    const { send } = (await start()).transport({});
    const line = (timestamp: number) => [
      {},
      [[{ type: "log", item_count: 1 }, { items: [{ timestamp }] }]],
    ];
    identifyDevice("3fa9c1d2");
    const before = line(Date.now() / 1000 - 1);
    await forgetMonitoring();
    await send(before);
    // Even dated after: a clock may drift.
    await send(line(Date.now() / 1000 + 60));
    identifyDevice("3fa9c1d2");
    await send(before);
    expect(sentry.sent).not.toHaveBeenCalled();

    const after = line(Date.now() / 1000 + 1);
    await send(after);
    expect(sentry.sent.mock.calls).toEqual([[after]]);
  });

  it("go with the calls of our own routes only", async () => {
    const [target] = (await start()).tracePropagationTargets;
    expect(target!.test("/api/sync/push")).toBe(true);
    expect(target!.test("https://elsewhere.example.test/api/")).toBe(false);
  });

  it("put a sync in the trace of the gestures before it", async () => {
    await start();
    noteGesture("create todos", 1000);
    noteGesture("update todos", 2000);
    await observeSync(async () => {
      await requestInSync(async () => "answer");
      return { sent: 2, received: 0 };
    });
    await observeSync(async () => ({ sent: 0, received: 0 }));

    const steps = sentry.startInactiveSpan.mock.results.map(
      ({ value }) => value,
    );
    const inTrace = { parentSpan: steps[0], forceTransaction: true };
    expect(steps.map(({ options }) => options)).toEqual([
      { name: "create todos", op: "ui.action", startTime: 1 },
      { name: "update todos", op: "ui.action", startTime: 2, ...inTrace },
      { name: "sync", op: "sync", ...inTrace },
      { name: "sync", op: "sync" },
    ]);
    expect(sentry.withActiveSpan.mock.calls[0]![0]).toBe(steps[2]);
    for (const step of steps) expect(step.end).toHaveBeenCalledOnce();
    // The second one moved nothing: no line for it.
    expect(sentry.logger.info.mock.calls).toEqual([
      ["Sync done", { sent: 2, received: 0 }],
    ]);
  });
});
