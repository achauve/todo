import { afterEach, expect, it, vi } from "vitest";

const browser = vi.hoisted(() => ({ loaded: vi.fn(), start: vi.fn() }));
vi.mock("@/lib/monitoring/browser", () => {
  browser.loaded();
  return { startBrowserMonitoring: browser.start };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("loads nothing of Sentry without a project address", async () => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
  await import("./instrumentation-client");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(browser.loaded).not.toHaveBeenCalled();
});

it("starts it with one, and goes on when it fails", async () => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o0.ingest.example.test/1");
  browser.start.mockImplementation(() => {
    throw new Error("Sentry failed");
  });
  const { onRouterTransitionStart } = await import("./instrumentation-client");
  await vi.waitFor(() => expect(browser.start).toHaveBeenCalledOnce());
  expect(onRouterTransitionStart).toBeTypeOf("function");
});
