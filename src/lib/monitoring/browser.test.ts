import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetMonitoring } from "./identity";

// Node cannot load the browser build of the SDK: a recorder takes its place.
// What is checked is what this application asks of it.
const sentry = vi.hoisted(() => {
  const scope = { clearBreadcrumbs: vi.fn() };
  return {
    init: vi.fn(),
    setUser: vi.fn(),
    captureException: vi.fn(),
    breadcrumbsIntegration: vi.fn((options: object) => ({
      name: "Breadcrumbs",
      options,
    })),
    makeFetchTransport: vi.fn(),
    makeBrowserOfflineTransport: () => (options: object) => options,
    getCurrentScope: () => scope,
    getIsolationScope: () => scope,
  };
});
vi.mock("@sentry/nextjs", () => sentry);
const followDevice = vi.hoisted(() => vi.fn());
vi.mock("./follow-device", () => ({ followDevice }));

interface Options {
  dataCollection: object;
  integrations: (defaults: { name: string }[]) => { name: string }[];
  beforeSend: (event: object) => Record<string, unknown>;
  transport: (options: object) => {
    maxQueueSize: number;
    flushAtStartup: boolean;
    shouldStore: (envelope: [{ sent_at?: string }, []]) => boolean;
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

it("asks for the errors only, and for no personal data", async () => {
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
  const at = (time: number): [{ sent_at: string }, []] => [
    { sent_at: new Date(time).toISOString() },
    [],
  ];

  it("keeps the last errors, and sends them at the next start", async () => {
    const transport = (await start()).transport({});
    expect(transport).toMatchObject({ maxQueueSize: 20, flushAtStartup: true });
    expect(transport.shouldStore(at(Date.now()))).toBe(true);
  });

  it("takes back nothing from before a sign-out, and everything after", async () => {
    const { shouldStore } = (await start()).transport({});
    const before = Date.now();
    await forgetMonitoring();
    expect(shouldStore(at(before))).toBe(false);
    expect(shouldStore(at(Date.now() + 1000))).toBe(true);
  });
});
