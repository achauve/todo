/**
 * Sign-in as the end-to-end tests run it: a fake address, a secret drawn for
 * this run, and emails written to a local folder. Nothing is ever sent.
 */
import { randomBytes } from "node:crypto";

export const E2E_EMAIL = "camille@example.test";
export const E2E_OUTBOX = ".mail-outbox/e2e";

// Drawn by the process that reads the configuration first, and inherited by
// the workers it starts.
process.env.E2E_AUTH_SECRET ??= randomBytes(32).toString("base64url");
export const E2E_SECRET = process.env.E2E_AUTH_SECRET;

export const signInEnv = (appUrl: string): Record<string, string> => ({
  AUTH_EMAIL: E2E_EMAIL,
  AUTH_SECRET: E2E_SECRET,
  AUTH_MAIL_TRANSPORT: "capture",
  AUTH_MAIL_OUTBOX: E2E_OUTBOX,
  APP_URL: appUrl,
});
