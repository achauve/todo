// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { securityHeaders } from "./security-headers";
import { sentryBuildOptions, sentryOrigin } from "./sentry";

const DSN = "https://key@o0.ingest.example.test/1";

const policy = (production: boolean, dsn?: string) =>
  securityHeaders(production, dsn).find(
    ({ key }) => key === "Content-Security-Policy",
  )?.value;

describe("the Content-Security-Policy", () => {
  it("opens the calls to the origin of the project, and nothing else", () => {
    const without = policy(true);
    expect(without).not.toContain("connect-src");
    expect(policy(true, "")).toBe(without);
    expect(policy(true, DSN)).toBe(
      `${without}; connect-src 'self' https://o0.ingest.example.test`,
    );
    expect(policy(false, DSN)).toBe("frame-ancestors 'none'");
  });

  it("stays closed on an address that is not one of a project", () => {
    for (const dsn of [
      "sntrys_wrong",
      "http://key@o0.ingest.example.test/1",
      "https://o0.ingest.example.test/1",
      "https://key@o0.ingest.example.test/",
      "https://key@o0.example.test;script-src/1",
      "https://key@*/1",
    ]) {
      expect(sentryOrigin(dsn), dsn).toBeNull();
      expect(policy(true, dsn), dsn).toBe(policy(true));
    }
  });
});

describe("the build", () => {
  const options = (env: Record<string, string>, commit = "0a1b2c3") =>
    sentryBuildOptions(env, { version: "1.2.3", commit });

  it("names the release like the application does", () => {
    expect(options({}).release?.name).toBe("todo@1.2.3+0a1b2c3");
    expect(options({}, "").release?.name).toBe("todo@1.2.3");
  });

  it("sends the source maps with a token only, and never leaves them online", () => {
    expect(options({}).sourcemaps).toEqual({ upload: false, delete: true });
    expect(
      options({ SENTRY_AUTH_TOKEN: "sntrys_fake_token" }).sourcemaps,
    ).toEqual({ upload: true, delete: true });
  });

  it("sends neither the Git history, which holds e-mail addresses, nor the address of the deployment", () => {
    expect(options({}).release).toMatchObject({
      setCommits: false,
      deploy: false,
    });
  });

  it("warns of a failure with its HTTP status, never with its message", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fail = (message: string) =>
      options({}).errorHandler?.(new Error(message));
    fail("Failed to create release: 401 Unauthorized for sntrys_fake_token");
    fail("Failed to create release: Network error at sntrys_fake_token");
    expect(warn.mock.calls).toEqual([
      ["Warning: Sentry failed during the build (HTTP 401)"],
      ["Warning: Sentry failed during the build (Error)"],
    ]);
    warn.mockRestore();
  });

  it("adds no public route", () => {
    expect(options({}).tunnelRoute).toBe(false);
  });
});
