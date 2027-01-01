import { expect, type Request } from "@playwright/test";

import { E2E_ACCOUNT, askForCode, signIn, test } from "./auth";
import { E2E_EMAIL } from "./auth-env";
import { goTo } from "./navigation";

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
