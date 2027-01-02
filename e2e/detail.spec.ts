import { expect, test } from "@playwright/test";

import { sampleProject, sampleTodo } from "../src/lib/model/samples";

import { goTo } from "./navigation";
import { openOffline } from "./offline";
import { waitForServiceWorker } from "./service-worker";
import { openWith } from "./todos";

const PLANNED_ON = "2027-01-14";

test.beforeEach(({ page }) =>
  page.clock.install({ time: new Date(2027, 0, 14, 10) }),
);

test("changes every field without network, and finds them after a reload", async ({
  page,
  context,
}) => {
  const project = sampleProject({ name: "Budget 2027", space: "pro" });
  await openWith(page, {
    projects: [project],
    todos: [
      sampleTodo({
        title: "Relire le devis",
        space: null,
        projectId: project.id,
        plannedOn: PLANNED_ON,
      }),
    ],
  });
  await waitForServiceWorker(page);
  await context.setOffline(true);

  await page
    .getByRole("button", { name: "Relire le devis", exact: true })
    .click();
  const detail = page.getByRole("region", { name: "Détail du todo" });
  await detail.getByRole("textbox", { name: "Titre" }).fill("Relire le bail");
  await page.keyboard.press("Enter");
  await detail.getByRole("button", { name: "Ajouter une note" }).click();
  await page.keyboard.type("Voir https://example.com/bail");
  await page.keyboard.press("Escape");
  await expect(detail.getByRole("link")).toHaveAttribute(
    "href",
    "https://example.com/bail",
  );
  await detail.getByRole("button", { name: /^Échéance/ }).click();
  await page.getByRole("menuitem", { name: "Choisir une date" }).click();
  await page.getByRole("button", { name: "vendredi 29 janvier" }).click();
  await detail.getByText("Perso", { exact: true }).click();
  await expect(
    page.getByText("Passé en Perso et sorti de Budget 2027"),
  ).toBeVisible();
  await detail.getByText("En attente", { exact: true }).click();
  await expect(
    detail.getByText(/^En attente depuis aujourd’hui/),
  ).toBeVisible();

  // The address holds the todo, and opens without network too.
  await openOffline(page);
  await expect(detail.getByRole("textbox", { name: "Titre" })).toHaveValue(
    "Relire le bail",
  );
  await expect(detail.getByRole("link")).toBeVisible();
  await expect(detail.getByRole("button", { name: /^Échéance/ })).toHaveText(
    /ven\. 29 janvier/,
  );
  await expect(detail.getByRole("radio", { name: "Perso" })).toBeChecked();
  await expect(detail.getByRole("radio", { name: "En attente" })).toBeChecked();
  await expect(detail.getByRole("button", { name: /^Projet/ })).toHaveText(
    /Ajouter/,
  );
});

test("comes back to the same place in the list", async ({ page, isMobile }) => {
  await openWith(page, {
    todos: Array.from({ length: 40 }, (_, index) =>
      sampleTodo({
        title: `Todo ${index + 1}`,
        plannedOn: PLANNED_ON,
        notedAt: new Date(2027, 0, 1, 0, index).toISOString(),
      }),
    ),
  });
  const row = page.getByRole("button", { name: "Todo 30", exact: true });
  await row.scrollIntoViewIfNeeded();
  // The message that the device is offline moves the list as it comes.
  await expect(
    page.getByText(/^Hors ligne/).filter({ visible: true }),
  ).toBeVisible();
  await row.scrollIntoViewIfNeeded();
  const topOfRow = () =>
    row.evaluate((element) => element.getBoundingClientRect().top);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const before = await topOfRow();

  await row.click();
  const detail = page.getByRole("region", { name: "Détail du todo" });
  await expect(detail).toBeFocused();
  if (isMobile) await expect(row).toBeHidden();
  else {
    // From one todo to the next, « back » still leads to the list.
    await page.getByRole("button", { name: "Todo 29", exact: true }).click();
    await expect(detail.getByRole("textbox", { name: "Titre" })).toHaveValue(
      "Todo 29",
    );
  }
  await page.goBack();
  await expect(detail).toHaveCount(0);
  await expect(row).toBeVisible();
  expect(await topOfRow()).toBe(before);
  await expect(page).toHaveURL(/\/$/);

  // With the keyboard: Escape closes a menu first, then the detail.
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(detail).toBeFocused();
  await detail.getByRole("button", { name: /^Prévu le/ }).press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(detail).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
  await expect(row).toBeFocused();
});

test("goes back only once, however fast it is closed", async ({
  page,
  isMobile,
}) => {
  await openWith(
    page,
    { todos: [sampleTodo({ title: "Relire", plannedOn: PLANNED_ON })] },
    "/a-venir",
  );
  await goTo(page, isMobile, "Aujourd’hui");
  const row = page.getByRole("button", { name: "Relire", exact: true });
  const detail = page.getByRole("region", { name: "Détail du todo" });
  const heading = page.getByRole("heading", { level: 1, name: /Aujourd’hui/ });

  await row.click();
  await expect(detail).toBeFocused();
  // Both in the same task: « back » has no time to act in between.
  await page.evaluate(() => {
    for (let press = 0; press < 2; press++) {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    }
  });
  await expect(detail).toHaveCount(0);
  await expect(row).toBeFocused();
  await expect(heading).toBeVisible();

  // And it closes again after that.
  await row.click();
  await detail
    .getByRole("button", { name: "Supprimer le todo" })
    .evaluate((button: HTMLElement) => {
      button.click();
      button.click();
    });
  await expect(detail).toHaveCount(0);
  await expect(page.getByText(/^Supprimé/)).toBeVisible();
  await expect(heading).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("keeps what was typed just before the page is loaded again", async ({
  page,
}) => {
  const todo = sampleTodo({ title: "Relire le devis", note: "Page 1" });
  await openWith(page, { todos: [todo] }, `/?todo=${todo.id}`);
  for (const [field, text] of [
    ["Titre", "Relire le bail"],
    ["Note", "Page 2"],
  ] as const) {
    if (field === "Note") {
      await page.getByRole("button", { name: "Modifier la note" }).click();
    }
    await page.getByRole("textbox", { name: field, exact: true }).fill(text);
    await page.reload();
  }
  await expect(page.getByRole("textbox", { name: "Titre" })).toHaveValue(
    "Relire le bail",
  );
  await expect(
    page.getByRole("region", { name: "Note", exact: true }),
  ).toHaveText("Page 2");
});

test("writes what another tab was typing, only once it is closed", async ({
  page,
  context,
}) => {
  const todo = sampleTodo({ title: "Relire le devis", plannedOn: PLANNED_ON });
  await openWith(page, { todos: [todo] }, `/?todo=${todo.id}`);
  const other = await context.newPage();
  await other.clock.install({ time: new Date(2027, 0, 14, 10) });
  await other.goto("/");
  await expect(other.getByText("Relire le devis")).toBeVisible();

  // The database refuses: the text is only in the tab where it is typed.
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  const title = page.getByRole("textbox", { name: "Titre" });
  await title.fill("Relire le bail");
  await title.blur();
  await other.reload();
  await expect(other.getByText("Relire le devis")).toBeVisible();
  await expect(title).toHaveValue("Relire le bail");

  await page.close();
  await expect(other.getByText("Relire le bail")).toBeVisible();
});
