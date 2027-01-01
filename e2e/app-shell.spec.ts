import { expect, test } from "@playwright/test";

import { openSignedIn } from "./device";
import { goTo } from "./navigation";

test("opens on « Aujourd’hui », in French", async ({ page }) => {
  await openSignedIn(page);
  await expect(page).toHaveTitle("Aujourd’hui · Todo");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(
    page.getByRole("heading", { level: 1, name: "Aujourd’hui" }),
  ).toBeVisible();
});

test("keeps the filter from one screen to the next, and once opened again", async ({
  page,
  isMobile,
}) => {
  await openSignedIn(page);
  const filter = page
    .getByRole("group", { name: "Espace affiché" })
    .filter({ visible: true });
  const pressed = filter.locator('[aria-pressed="true"]');
  await expect(pressed).toHaveText("Tout");
  await filter.getByRole("button", { name: "Perso", exact: true }).click();
  await goTo(page, isMobile, "À venir");
  await expect(page).toHaveURL("/a-venir");
  await expect(pressed).toHaveText("Perso");
  await page.reload();
  await expect(pressed).toHaveText("Perso");
});

test("fits the screen, with targets a finger can hit", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The size of an iPhone");
  await openSignedIn(page);
  await expect(page.getByText("Hors ligne.")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
  const targets = page.locator("a, button").filter({ visible: true });
  expect(await targets.count()).toBe(14);
  for (const target of await targets.all()) {
    const box = (await target.boundingBox())!;
    expect(box.height, await target.innerText()).toBeGreaterThanOrEqual(44);
    expect(box.width, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
});

test("follows the light or dark theme of the system", async ({ page }) => {
  const colors = () =>
    page.evaluate(() => {
      const { backgroundColor, color } = getComputedStyle(document.body);
      return [backgroundColor, color];
    });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  expect(await colors()).toEqual(["rgb(255, 255, 255)", "rgb(22, 24, 27)"]);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  expect(await colors()).toEqual(["rgb(17, 19, 21)", "rgb(236, 238, 240)"]);
});

test("leads back to the application from an unknown address", async ({
  page,
}) => {
  await openSignedIn(page);
  const response = await page.goto("/nulle-part");
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle(/^Page introuvable/);
  await page.getByRole("link", { name: "Aller à Aujourd’hui" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Aujourd’hui/,
  );
});
