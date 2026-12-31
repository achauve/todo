/** A signed-in browser, for the Postgres tests of the routes. */
import type { Client } from "pg";
import { vi } from "vitest";

import { newId } from "@/lib/model/ids";
import { readAccount } from "@/server/auth/config";
import { SESSION_COOKIE } from "@/server/auth/cookies";
import { createSession } from "@/server/auth/store";
import { hashToken, newToken } from "@/server/auth/tokens";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The account of the environment; undo it with `vi.unstubAllEnvs`. */
export function stubAccount(): void {
  vi.stubEnv("AUTH_EMAIL", "camille@example.test");
  vi.stubEnv("AUTH_SECRET", "test-secret-".padEnd(40, "x"));
}

/** Opens a session and returns the headers a page of the application sends. */
export async function sessionHeaders(
  client: Client,
): Promise<Record<string, string>> {
  const token = newToken();
  const now = new Date();
  await createSession(client, {
    id: newId(),
    accountId: readAccount().id,
    tokenHash: hashToken(token),
    now,
    expiresAt: new Date(now.getTime() + DAY_MS),
    device: { browser: "safari", system: "mac", installed: false },
  });
  return {
    origin: "http://localhost:3000",
    host: "localhost:3000",
    "content-type": "application/json",
    cookie: `${SESSION_COOKIE}=${token}`,
  };
}
