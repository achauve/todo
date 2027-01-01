import { expect, type Page, type Request } from "@playwright/test";
import type { Client } from "pg";

import { E2E_ACCOUNT, askForCode, signIn, test } from "./auth";
import { E2E_EMAIL } from "./auth-env";
import { goTo } from "./navigation";

const SIGN_OUT = "**/api/auth/logout";

/** From any screen, down to the sign-in page. */
async function signOut(page: Page): Promise<void> {
  await page.goto("/reglages");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(page.getByText("Vous êtes déconnecté.")).toBeVisible();
}

async function openSessions(database: Client): Promise<number> {
  const { rowCount } = await database.query(
    "select 1 from auth_sessions where account_id = $1 and revoked_at is null",
    [E2E_ACCOUNT],
  );
  return rowCount ?? 0;
}

test("signs in with the code of the email, and stays signed in", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL("/connexion");
  const code = await askForCode(page);

  await page
    .getByLabel("Code de connexion")
    .fill(code === "000000" ? "000001" : "000000");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Code incorrect. Il vous reste 2 essais.",
  );
  await page.getByLabel("Code de connexion").fill(code);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Aujourd’hui",
  );

  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({
    name: "todo_session",
    httpOnly: true,
    sameSite: "Lax",
  });

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Aujourd’hui",
  );
  await page.goto("/connexion");
  await expect(page).toHaveURL("/");
});

test("signs out: the device closes, and the session ends on the server", async ({
  page,
  context,
  database,
  isMobile,
}) => {
  await signIn(page, database);
  await goTo(page, isMobile, "Réglages");
  await expect(page.getByText(E2E_EMAIL)).toBeVisible();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(page).toHaveURL("/connexion");
  await expect(page.getByText("Vous êtes déconnecté.")).toBeVisible();
  await expect.poll(() => context.cookies()).toEqual([]);
  const { rows } = await database.query(
    "select revoked_at from auth_sessions where account_id = $1",
    [E2E_ACCOUNT],
  );
  expect(rows[0].revoked_at).not.toBeNull();

  await page.goBack();
  await expect(page).toHaveURL("/connexion");
});

test("stays signed out when a sync still under way answers last", async ({
  page,
  context,
  database,
  isMobile,
}) => {
  await signIn(page, database);
  await goTo(page, isMobile, "Réglages");
  await expect(page.getByText(E2E_EMAIL)).toBeVisible();
  // The server accepts the session, then waits for the todos.
  await database.query("begin");
  await database.query("lock table todos in access exclusive mode");
  const isPull = (request: Request) => request.url().endsWith("/sync/pull");
  const ended = Promise.race([
    page.waitForEvent("requestfinished", isPull),
    page.waitForEvent("requestfailed", isPull),
  ]);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect
    .poll(async () => {
      const { rowCount } = await database.query(
        "select 1 from pg_locks where relation = 'todos'::regclass and not granted",
      );
      return rowCount;
    })
    .toBe(1);

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(page.getByText("Vous êtes déconnecté.")).toBeVisible();
  await expect.poll(() => context.cookies()).toEqual([]);
  const { rows } = await database.query(
    "select revoked_at from auth_sessions where account_id = $1",
    [E2E_ACCOUNT],
  );
  expect(rows[0].revoked_at).not.toBeNull();

  // Its answer would give the cookie of that session back.
  await database.query("commit");
  await ended;
  expect(await context.cookies()).toEqual([]);
});

test.describe("with a sign-out the server has not confirmed", () => {
  // On WebKit, `page.route` no longer sees the calls of a page that a service
  // worker runs: the sign-out would leave for real.
  test.use({ serviceWorkers: "block" });

  test("signs in again with a sign-out still to confirm, and stays signed in", async ({
    page,
    database,
  }) => {
    await signIn(page, database);
    await page.route("**/api/auth/logout", (route) => route.abort());
    await page.goto("/reglages");
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Se déconnecter" })
      .click();
    await expect(page).toHaveURL("/connexion");
    await expect(page.getByText("Vous êtes déconnecté.")).toBeVisible();

    const code = await askForCode(page);
    await page.unroute("**/api/auth/logout");
    let signOuts = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/auth/logout")) signOuts += 1;
    });
    await page.getByLabel("Code de connexion").fill(code);
    await expect(page).toHaveURL("/");
    // The list of the devices is asked for with the session that just began.
    await page.goto("/reglages");
    await expect(
      page.getByRole("list", { name: "Appareils connectés" }),
    ).toBeVisible();
    expect(signOuts).toBe(0);
  });

  test("confirms a sign-out the server first refused, without opening the page again", async ({
    page,
    context,
    database,
  }) => {
    await signIn(page, database);
    let refused = 0;
    await page.route(SIGN_OUT, async (route) => {
      if (refused > 0) return route.continue();
      refused += 1;
      await route.fulfill({ status: 503, json: { error: "unavailable" } });
    });
    await signOut(page);
    await expect.poll(() => refused).toBe(1);
    expect(await openSessions(database)).toBe(1);
    await expect.poll(() => context.cookies()).toEqual([]);
    expect(await openSessions(database)).toBe(0);
  });

  test("keeps the session another tab opens, with a sign-out still to confirm", async ({
    page,
    context,
    database,
  }) => {
    await signIn(page, database);
    // Held on its way: once let go, it leaves with the cookie of the moment.
    let letGo = () => {};
    const held = new Promise<void>((resolve) => (letGo = resolve));
    const isHeld = page.waitForRequest(SIGN_OUT);
    let signOuts = 0;
    await page.route(SIGN_OUT, async (route) => {
      signOuts += 1;
      await held;
      await route.continue();
    });
    await signOut(page);
    await isHeld;

    const other = await context.newPage();
    await other.route(SIGN_OUT, (route) => {
      signOuts += 1;
      return route.abort();
    });
    await other.goto("/connexion");
    const code = await askForCode(other);
    let isVerified = false;
    other.on("request", (request) => {
      if (request.url().endsWith("/api/auth/verify")) isVerified = true;
    });
    await other.getByLabel("Code de connexion").fill(code);
    // The code waits for that sign-out, which ends the session before.
    await expect(
      other.getByRole("button", { name: "Changer d'adresse" }),
    ).toBeDisabled();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    expect(isVerified).toBe(false);
    letGo();
    await expect(other).toHaveURL("/");
    await expect(page).toHaveURL("/");
    expect(signOuts).toBe(1);
    expect(await openSessions(database)).toBe(1);
    await other.goto("/reglages");
    await expect(
      other.getByRole("list", { name: "Appareils connectés" }),
    ).toBeVisible();
  });

  test("sends no sign-out from a tab while another one signs in", async ({
    page,
    context,
    database,
  }) => {
    await signIn(page, database);
    await page.route(SIGN_OUT, (route) => route.abort());
    await signOut(page);
    const other = await context.newPage();
    await other.route(SIGN_OUT, (route) => route.abort());
    await other.goto("/connexion");
    const code = await askForCode(other);

    let signOuts = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/auth/logout")) signOuts += 1;
    });
    await page.unroute(SIGN_OUT);
    for (let count = 0; count < 5; count += 1) {
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
    }
    await other.getByLabel("Code de connexion").fill(code);
    await expect(other).toHaveURL("/");
    await expect(page).toHaveURL("/");
    expect(signOuts).toBe(0);
    expect(await openSessions(database)).toBe(1);
  });
});

test("disconnects another device, which empties itself", async ({
  page,
  browser,
  database,
}) => {
  await signIn(page, database);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, database);

  await page.goto("/reglages");
  const list = page.getByRole("list", { name: "Appareils connectés" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await list.getByRole("button", { name: /^Déconnecter / }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Déconnecter" })
    .click();
  await expect(list.getByRole("listitem")).toHaveCount(1);

  await other.goto("/reglages");
  await expect(other).toHaveURL("/connexion");
  await expect(
    other.getByText("Cet appareil a été déconnecté depuis un autre."),
  ).toBeVisible();
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await other.context().close();
});

test("locks once the session is over, and opens again with a code", async ({
  page,
  database,
}) => {
  await signIn(page, database);
  // Its first sync may still run: once refused, it would go to the sign-in
  // page by itself, in the middle of the navigation below.
  await page.goto("about:blank");
  await database.query(
    "update auth_sessions set expires_at = now() where account_id = $1",
    [E2E_ACCOUNT],
  );
  await page.goto("/reglages");
  await expect(page).toHaveURL("/connexion");
  await expect(page.getByText("Votre session a expiré.")).toBeVisible();
  await expect(page.getByLabel("Adresse e-mail")).toHaveValue(E2E_EMAIL);
  await page.goto("/");
  await expect(page).toHaveURL("/connexion");

  await signIn(page, database);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Aujourd’hui",
  );
});
