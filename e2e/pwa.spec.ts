import { expect, test, type Page } from "@playwright/test";

import { SCREENS } from "../scripts/screens.mjs";

import { openSignedIn } from "./device";
import { goTo } from "./navigation";
import { openOffline } from "./offline";
import { waitForServiceWorker } from "./service-worker";

const HEADINGS: Record<string, string> = {
  "/": "Aujourd’hui",
  "/a-venir": "À venir",
  "/boite-de-reception": "Boîte de réception",
  "/en-attente": "En attente",
  "/projets": "Projets",
  "/recherche": "Recherche",
  "/reglages": "Réglages",
  "/termines": "Terminés",
};

async function expectScreen(page: Page, path: string): Promise<void> {
  await expect(page).toHaveURL(path);
  await expect(
    page.getByRole("heading", { level: 1, name: HEADINGS[path] }),
  ).toBeVisible();
}

test("every screen opens cold without network, after a single visit", async ({
  page,
  context,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await openSignedIn(page);
  await waitForServiceWorker(page);
  await page.close();
  await context.setOffline(true);

  // The sign-in page sends an open device to the application.
  for (const path of SCREENS.filter((screen) => screen !== "/connexion")) {
    // A new page each time, as when the application starts.
    const cold = await context.newPage();
    cold.on("pageerror", (error) => errors.push(error));
    await openOffline(cold, path);
    await expectScreen(cold, path);
    // The styles come from the device too.
    await expect(cold.getByRole("heading", { level: 1 })).toHaveCSS(
      "font-weight",
      "700",
    );
    await expect(
      cold.getByText(/^Hors ligne/).filter({ visible: true }),
    ).toBeVisible();
    await cold.close();
  }
  expect(errors).toEqual([]);

  // What a screen shows can be in its address.
  const cold = await context.newPage();
  await openOffline(cold, "/projets?id=42");
  await expect(
    cold.getByRole("heading", { level: 1, name: "Projets" }),
  ).toBeVisible();
});

test("a device that is not signed in opens on the sign-in page without network", async ({
  page,
  context,
}) => {
  await page.goto("/connexion");
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await openOffline(page, "/a-venir");
  await expect(page).toHaveURL("/connexion");
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
});

test("goes from one screen to the next without network, and without loading a page", async ({
  page,
  context,
  isMobile,
}) => {
  await openSignedIn(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await openOffline(page);
  await expectScreen(page, "/");
  await page.evaluate(() => Object.assign(window, { samePage: true }));

  for (const [path, name] of [
    ...Object.entries(HEADINGS).filter(
      ([path]) => path !== "/" && path !== "/recherche",
    ),
    ["/", HEADINGS["/"]!] as const,
  ]) {
    await goTo(page, isMobile, name);
    await expectScreen(page, path);
  }
  await page.getByRole("link", { name: "Rechercher" }).click();
  await expectScreen(page, "/recherche");
  expect(await page.evaluate(() => "samePage" in window)).toBe(true);
});

test("an asset asked for with a deployment identifier comes from the device", async ({
  page,
  context,
}) => {
  // Vercel gives a build an identifier, and Next.js then asks for every asset
  // as `...?dpl=<id>`. This build has none.
  await page.goto("/connexion");
  await waitForServiceWorker(page);
  await context.setOffline(true);
  const status = await page.evaluate(async () => {
    const script = Array.from(document.scripts, ({ src }) => src).find((src) =>
      src.includes("/_next/static/"),
    );
    return (await fetch(`${script}?dpl=never-asked-for`)).status;
  });
  expect(status).toBe(200);
});

test("can be installed, with its icons", async ({ page, request }) => {
  await page.goto("/connexion");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({
    name: "Todo",
    start_url: "/",
    display: "standalone",
    lang: "fr",
  });
  for (const icon of manifest.icons) {
    const answer = await request.get(icon.src);
    expect(answer.headers()["content-type"], icon.src).toBe(icon.type);
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "sizes",
    "180x180",
  );
  await expect(
    page.locator('meta[name="mobile-web-app-capable"]'),
  ).toHaveAttribute("content", "yes");
});

test("the settings explain the installation on an iPhone", async ({
  page,
  isMobile,
}) => {
  await openSignedIn(page, "/reglages");
  await expect(page.getByRole("heading", { name: "Compte" })).toBeVisible();
  const section = page.getByRole("region", { name: "Installer l’application" });
  // Chromium offers nothing under automation.
  await expect(section).toHaveCount(isMobile ? 1 : 0);
  if (isMobile) await expect(section.getByRole("listitem")).toHaveCount(3);
});

test("the browser never keeps the script of the service worker", async ({
  request,
}) => {
  const answer = await request.get("/sw.js");
  expect(answer.headers()["cache-control"]).toContain("no-cache");
});
