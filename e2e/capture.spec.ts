import { expect, test, type Page } from "@playwright/test";

import { openSignedIn } from "./device";
import { goTo } from "./navigation";

interface StoredTodo {
  title: string;
  plannedOn: string | null;
  space: string | null;
}

/** The todos of the device, as its local database holds them. */
const storedTodos = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("todo");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<StoredTodo[]>((resolve, reject) => {
      const request = db.transaction("todos").objectStore("todos").getAll();
      request.onsuccess = () => resolve(request.result as StoredTodo[]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows;
  });
const titles = async (page: Page) =>
  (await storedTodos(page)).map(({ title }) => title).sort();

const title = (page: Page) =>
  page.getByRole("textbox", { name: "Titre du todo" });
const open = (page: Page) =>
  page
    .getByRole("button", { name: "Ajouter un todo" })
    .filter({ visible: true })
    .click();

test("adds todos in a row from any screen, without leaving it", async ({
  page,
  isMobile,
}) => {
  await openSignedIn(page);
  await goTo(page, isMobile, "À venir");
  await open(page);
  await expect(title(page)).toBeFocused();
  await page.keyboard.type("Appeler Paul");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Réserver le train demain");
  await expect(page.locator("mark")).toHaveText("demain");
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Ajouté pour demain : Réserver le train"),
  ).toBeVisible();
  await expect(title(page)).toHaveValue("");
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL("/a-venir");
  expect(await titles(page)).toEqual(["Appeler Paul", "Réserver le train"]);
});

test("loses nothing when the application closes right after Enter", async ({
  page,
}) => {
  await openSignedIn(page);
  for (const name of ["Un", "Deux", "Trois"]) {
    await open(page);
    await title(page).fill(name);
    await page.keyboard.press("Enter");
    await page.reload();
  }
  // The last one may be written by the page that has just opened.
  await expect.poll(() => titles(page)).toEqual(["Deux", "Trois", "Un"]);
  await open(page);
  await expect(title(page)).toHaveValue("");
});

test("keeps what is typed when the application closes", async ({ page }) => {
  await openSignedIn(page);
  await open(page);
  await title(page).pressSequentially("Appeler Paul vendredi");
  await page.reload();
  await open(page);
  await expect(title(page)).toHaveValue("Appeler Paul vendredi");
});

test("keeps the marks on the words they mark, over several lines", async ({
  page,
}) => {
  await openSignedIn(page);
  await open(page);
  await title(page).fill(
    "Envoyer à Camille le devis signé et la liste des travaux de la salle de bains avant vendredi",
  );
  const field = await title(page).evaluate((element) => ({
    hidden: element.scrollHeight - element.clientHeight,
    width: element.clientWidth,
    lines: Math.round((element.clientHeight - 22) / 22),
  }));
  expect(field.hidden).toBe(0);
  expect(field.lines).toBeGreaterThan(1);
  const mirror = page.locator("mark").locator("..");
  expect(await mirror.evaluate((element) => element.clientWidth)).toBe(
    field.width,
  );
  const style = (locator: ReturnType<Page["locator"]>) =>
    locator.evaluate((element) => {
      const { font, letterSpacing, padding, lineHeight } =
        getComputedStyle(element);
      return { font, letterSpacing, padding, lineHeight };
    });
  expect(await style(mirror)).toEqual(await style(title(page)));
});

test("fits the iPhone, with targets a finger can hit", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The size of an iPhone");
  await page.setViewportSize({ width: 375, height: 667 });
  await openSignedIn(page);
  await open(page);
  await title(page).fill("Appeler Paul le 3 mars 2028 pour demain");
  const panel = page.getByRole("dialog");
  for (const picker of [null, /^Prévu/, /^Échéance/, "Projet"]) {
    if (picker !== null) {
      await panel.getByRole("button", { name: picker }).last().click();
    }
    expect(
      await panel.evaluate(({ scrollWidth, clientWidth }) => [
        scrollWidth - clientWidth,
        document.documentElement.scrollWidth - window.innerWidth,
      ]),
    ).toEqual([0, 0]);
    for (const target of await panel.locator("button, label").all()) {
      if (!(await target.isVisible())) continue;
      const box = (await target.boundingBox())!;
      expect(box.height, await target.innerText()).toBeGreaterThanOrEqual(43.9);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
    }
  }
});
