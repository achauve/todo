import { expect, test } from "@playwright/test";

import { sampleProject, sampleTodo } from "../src/lib/model/samples";

import { openWith } from "./todos";

const INBOX = "/boite-de-reception";

test.beforeEach(({ page }) =>
  page.clock.install({ time: new Date(2027, 0, 14, 10) }),
);

test("receives a todo with its title alone, and lets go of it once in a project", async ({
  page,
}) => {
  await openWith(
    page,
    {
      projects: [
        sampleProject({ name: "Budget 2027", space: "pro" }),
        sampleProject({ name: "Vacances", space: "perso" }),
      ],
      todos: [
        sampleTodo({
          title: "Renouveler la carte",
          space: "perso",
          notedAt: new Date(2027, 0, 8, 10).toISOString(),
        }),
      ],
    },
    INBOX,
  );
  await page
    .getByRole("button", { name: "Ajouter un todo" })
    .filter({ visible: true })
    .click();
  await page.keyboard.type("Idée de cadeau");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  const added = page
    .getByRole("region", { name: "Cette semaine 1" })
    .getByRole("checkbox", { name: "Idée de cadeau (Pro)" });
  await expect(added).toBeVisible();

  // With the keyboard, from the menu to the list of projects.
  await page.getByRole("button", { name: "Prévoir : Idée de cadeau" }).focus();
  await page.keyboard.press("Enter");
  // The menu shows a moment before it takes the keys.
  await expect(
    page.getByRole("menuitem", { name: /^Aujourd’hui/ }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Budget 2027 (Pro)" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Vacances (Perso)" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Rangé dans Vacances")).toBeVisible();
  await expect(added).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(
    page
      .getByRole("region", { name: "La semaine dernière 1" })
      .getByText("ven. 8"),
  ).toBeVisible();
});
