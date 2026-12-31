import { defineConfig, devices } from "@playwright/test";

import { signInEnv } from "./e2e/auth-env";

const port = Number(process.env.PORT ?? 3000);
const baseURL = `http://localhost:${port}`;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI
    ? [
        ["github"],
        ["html", { open: "never" }],
        ["json", { outputFile: "playwright-results.json" }],
      ]
    : "list",
  use: {
    baseURL,
    // Also kept when a retry then passes: attempts that pass leave no file.
    trace: "retain-on-failure",
  },
  // The application is used on a Mac and on an iPhone.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-safari", use: { ...devices["iPhone 15"] } },
  ],
  // E2E tests run against a fresh production build.
  webServer: {
    command: `pnpm build && pnpm start --port ${port}`,
    url: baseURL,
    env: signInEnv(baseURL),
    // Never test what already answers on this port: it can be another
    // application, or another branch in its own worktree. Set PORT instead.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
