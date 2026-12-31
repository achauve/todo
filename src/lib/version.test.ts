// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";

import packageJson from "../../package.json";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** The version as the application reads it, with what the build writes. */
async function build(commit: string | undefined) {
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", commit);
  const { default: config } = await import("../../next.config");
  for (const [name, value] of Object.entries(config.env ?? {})) {
    vi.stubEnv(name, value);
  }
  return import("./version");
}

it("gives the version of package.json and the commit of the build", async () => {
  const { APP_VERSION, APP_COMMIT } = await build(
    "0123456789abcdef0123456789abcdef01234567",
  );
  expect(APP_VERSION).toBe(packageJson.version);
  expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  expect(APP_COMMIT).toBe("0123456");
});

it("has no commit when the build is not made by Vercel", async () => {
  const { APP_VERSION, APP_COMMIT } = await build(undefined);
  expect(APP_VERSION).toBe(packageJson.version);
  expect(APP_COMMIT).toBeNull();
});
