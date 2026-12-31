import { expect, test } from "@playwright/test";

import { openSignedIn } from "./device";

test("opens the home page, in French", async ({ page }) => {
  await openSignedIn(page);
  await expect(page).toHaveTitle("Todo");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(
    page.getByRole("heading", { level: 1, name: "Todo" }),
  ).toBeVisible();
});

test("follows the light or dark theme of the system", async ({ page }) => {
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  const light = await background();

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  expect(await background()).not.toBe(light);
});
