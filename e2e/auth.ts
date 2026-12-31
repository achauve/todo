/** Signing in for real: the code comes from the captured emails. */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

import { test as base, expect, type Page } from "@playwright/test";
import { Client } from "pg";

import { accountId } from "../src/server/auth/config";

import { E2E_EMAIL, E2E_OUTBOX, E2E_SECRET } from "./auth-env";

export const E2E_ACCOUNT = accountId(E2E_EMAIL, E2E_SECRET);
const SIGN_IN_TESTS_LOCK = 4_930_922;

/**
 * There is one account: the tests that sign in run one at a time, all
 * browsers together, and each one starts without session nor past requests.
 */
export const test = base.extend<{ database: Client }>({
  database: [
    async ({}, provide) => {
      const connectionString = process.env.DATABASE_URL;
      if (!connectionString) {
        throw new Error("DATABASE_URL is required by the sign-in tests");
      }
      const client = new Client({ connectionString });
      await client.connect();
      try {
        await client.query("select pg_advisory_lock($1)", [SIGN_IN_TESTS_LOCK]);
        await client.query("delete from auth_requests");
        await client.query("delete from auth_sessions where account_id = $1", [
          E2E_ACCOUNT,
        ]);
        await provide(client);
      } finally {
        await client.end();
      }
    },
    // Waiting for the turn does not count in the time of the test.
    { auto: true, timeout: 120_000 },
  ],
});

/** The code of the last email captured since `since`. */
async function readCode(since: number): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(async () => {
      const names = await readdir(E2E_OUTBOX).catch(() => []);
      const recent = names
        .filter((name) => Number(name.split("-")[0]) >= since)
        .sort();
      for (const name of recent) {
        const { text } = JSON.parse(
          await readFile(path.join(E2E_OUTBOX, name), "utf8"),
        ) as { text: string };
        code = / : (\d{6})$/m.exec(text)?.[1] ?? code;
      }
      return code;
    })
    .toBeDefined();
  return code!;
}

/** From the sign-in page: asks for a code, and gives it. */
export async function askForCode(page: Page): Promise<string> {
  const since = Date.now();
  await page.getByLabel("Adresse e-mail").fill(E2E_EMAIL);
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.getByLabel("Code de connexion")).toBeVisible();
  return readCode(since);
}

export async function signIn(page: Page, database: Client): Promise<void> {
  await page.goto("/connexion");
  const code = await askForCode(page);
  await page.getByLabel("Code de connexion").fill(code);
  await expect(page).toHaveURL("/");
  // The next sign-in of the test does not wait a minute.
  await database.query("delete from auth_requests");
}
