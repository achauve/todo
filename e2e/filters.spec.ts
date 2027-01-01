import { expect, test, type Page } from "@playwright/test";

import { sampleProject, sampleTodo } from "../src/lib/model/samples";
import { PRIORITIES, type Priority, type Todo } from "../src/lib/model/schema";

import { openSignedIn } from "./device";
import { goTo } from "./navigation";
import { waitForServiceWorker } from "./service-worker";
import { openWith } from "./todos";

const NOW = new Date(2027, 0, 14, 10);
const TODAY = "2027-01-14";

const group = (page: Page, name: string) =>
  page.getByRole("group", { name }).filter({ visible: true });
const priority = (page: Page, name: Priority) =>
  group(page, "Priorités affichées").getByRole("button", {
    name: `Priorité ${name}`,
  });
const space = (page: Page, name: string) =>
  group(page, "Espace affiché").getByRole("button", { name, exact: true });
const pressed = (page: Page) =>
  group(page, "Priorités affichées")
    .locator('[aria-pressed="true"]')
    .allInnerTexts();
/** The titles in sight, whatever their order. */
const titles = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("checkbox")
    .evaluateAll((boxes) =>
      boxes
        .map((box) => box.getAttribute("aria-label")!.split(" (")[0]!)
        .sort(),
    );

/** The same four todos for a screen: Pro and Perso, P0, P1 and none. */
const four = (name: string, changes: Partial<Todo>) => [
  sampleTodo({ title: `${name} pro P0`, priority: "P0", ...changes }),
  sampleTodo({ title: `${name} pro P1`, priority: "P1", ...changes }),
  sampleTodo({ title: `${name} pro sans`, ...changes }),
  sampleTodo({
    title: `${name} perso P0`,
    priority: "P0",
    space: "perso",
    ...changes,
  }),
];

test("combines the space and the priorities on every screen, offline and once opened again", async ({
  page,
  context,
  isMobile,
}) => {
  await page.clock.install({ time: NOW });
  const site = sampleProject({ name: "Refonte du site", space: "pro" });
  const inSite = { space: null, projectId: site.id };
  await openWith(page, {
    projects: [site, sampleProject({ name: "Vacances", space: "perso" })],
    todos: [
      ...four("Jour", { plannedOn: TODAY }),
      sampleTodo({ title: "Retard", plannedOn: "2027-01-11" }),
      ...four("Boîte", {}),
      ...four("Futur", { plannedOn: "2027-01-20" }),
      ...four("Attente", { status: "waiting" }),
      ...four("Fini", { status: "done", statusAt: "2027-01-08T10:00:00.000Z" }),
      sampleTodo({ title: "Site P0", priority: "P0", ...inSite }),
      sampleTodo({ title: "Site sans", ...inSite }),
    ],
  });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await expect.poll(() => titles(page)).toHaveLength(5);
  await expect.poll(() => pressed(page)).toEqual(["Tout"]);

  await priority(page, "P0").click();
  await expect
    .poll(() => titles(page))
    .toEqual(["Jour perso P0", "Jour pro P0"]);
  await priority(page, "P1").click();
  await space(page, "Pro").click();
  await expect.poll(() => pressed(page)).toEqual(["P0", "P1"]);
  await expect(
    page.getByText("3 todos masqués par les filtres, dont 1 en retard."),
  ).toBeVisible();

  const screens = [
    ["Aujourd’hui", "Jour"],
    ["Boîte de réception", "Boîte"],
    ["À venir", "Futur"],
    ["En attente", "Attente"],
    ["Terminés", "Fini"],
  ] as const;
  for (const [screen, name] of screens) {
    await goTo(page, isMobile, screen);
    await expect
      .poll(() => titles(page))
      .toEqual([`${name} pro P0`, `${name} pro P1`]);
  }
  // The counts of the navigation follow, whatever the screen.
  const navigation = page.getByRole("navigation", { name: "Écrans" });
  await expect(
    navigation.getByRole("link", { name: "Aujourd’hui 2 todos" }),
  ).toBeVisible();
  await expect(
    navigation.getByRole("link", { name: /^Boîte.* 2 todos$/ }),
  ).toBeVisible();

  await page.reload();
  await expect.poll(() => titles(page)).toEqual(["Fini pro P0", "Fini pro P1"]);
  await expect.poll(() => pressed(page)).toEqual(["P0", "P1"]);

  // Every project of the space stays, and only its count changes.
  await goTo(page, isMobile, "Projets");
  const main = page.getByRole("main");
  await expect(main.getByText("Vacances")).toBeHidden();
  const project = main.getByRole("link", { name: /^Refonte du site/ });
  await expect(project).toContainText("1 P0 ou P1 à faire");
  await project.click();
  await expect.poll(() => titles(page)).toEqual(["Site P0"]);
  await expect(group(page, "Espace affiché")).toHaveCount(isMobile ? 0 : 1);

  // Both filters go at once.
  await page.getByRole("button", { name: "Tout afficher" }).click();
  await expect.poll(() => titles(page)).toEqual(["Site P0", "Site sans"]);
  await goTo(page, isMobile, "Aujourd’hui");
  await expect.poll(() => titles(page)).toHaveLength(5);
  await expect.poll(() => pressed(page)).toEqual(["Tout"]);

  // The search too.
  await page.getByRole("link", { name: "Rechercher" }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.type("jour");
  await expect.poll(() => titles(page)).toHaveLength(4);
  for (const name of PRIORITIES) await priority(page, name).click();
  await expect
    .poll(() => titles(page))
    .toEqual(["Jour perso P0", "Jour pro P0", "Jour pro P1"]);
  await expect(
    page.getByText("1 résultat sans priorité masqué par le filtre."),
  ).toBeVisible();
  // The last one taken off shows everything again.
  for (const name of PRIORITIES) await priority(page, name).click();
  await expect.poll(() => pressed(page)).toEqual(["Tout"]);
  await expect.poll(() => titles(page)).toHaveLength(4);
});

test("adds a todo with the priority of the filter, and says when it is hidden", async ({
  page,
}) => {
  await page.clock.install({ time: NOW });
  await openWith(page, { todos: [] });
  await priority(page, "P0").click();
  await priority(page, "P1").click();
  await page
    .getByRole("button", { name: "Ajouter un todo" })
    .filter({ visible: true })
    .click();
  const panel = page.getByRole("dialog", { name: "Ajouter un todo" });
  await expect(
    panel.getByRole("button", { name: "Priorité : P1" }),
  ).toBeVisible();
  await page.keyboard.type("Relire le contrat");
  await page.keyboard.press("Enter");
  await expect(
    panel.getByText("Ajouté pour aujourd’hui : Relire le contrat"),
  ).toBeVisible();
  await page.keyboard.type("Appeler Paul p2");
  await page.keyboard.press("Enter");
  await expect(
    panel.getByText(
      "Ajouté en P2 pour aujourd’hui, masqué par le filtre : Appeler Paul",
    ),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect.poll(() => titles(page)).toEqual(["Relire le contrat"]);

  // From the detail, which stays open over a list the todo has left.
  await page
    .getByRole("button", { name: "Priorité P1, Relire le contrat" })
    .click();
  const detail = page.getByRole("region", { name: "Détail du todo" });
  await detail.getByRole("button", { name: /^Priorité/ }).click();
  await page.getByRole("menuitemradio", { name: "Sans priorité" }).click();
  await expect(
    page.getByText("Priorité retirée, masqué par le filtre"),
  ).toBeVisible();
  await expect(detail).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "Aucun P0 ni P1 aujourd’hui" }),
  ).toBeVisible();
});

test("chooses the priorities from a French keyboard", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The shortcuts are for a keyboard.");
  await openSignedIn(page);
  await expect(priority(page, "P0")).toBeVisible();
  const digit = (key: string, code: string) =>
    page.evaluate(
      (init) =>
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", {
            ...init,
            bubbles: true,
            cancelable: true,
          }),
        ),
      { key, code },
    );
  await page.keyboard.press("p");
  await digit("à", "Digit0");
  await page.keyboard.press("p");
  await digit("é", "Digit2");
  await expect.poll(() => pressed(page)).toEqual(["P0", "P2"]);
  await page.keyboard.press("p");
  await page.keyboard.press("t");
  await expect.poll(() => pressed(page)).toEqual(["Tout"]);
  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await expect(page).toHaveURL("/projets");
});

test("holds the two filters on one line of an iPhone, and on two below 375 px", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The size of an iPhone");
  await openSignedIn(page);
  // What is measured below does not wait for the device to open.
  await expect(space(page, "Pro")).toBeVisible();
  await expect(priority(page, "P0")).toBeVisible();
  for (const [width, lines] of [
    [430, 1],
    [375, 1],
    [374, 2],
    [320, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 700 });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
    const buttons = await Promise.all(
      ["Espace affiché", "Priorités affichées"].map((name) =>
        group(page, name).getByRole("button").all(),
      ),
    );
    const boxes = await Promise.all(
      buttons.flat().map(async (button) => (await button.boundingBox())!),
    );
    expect(boxes).toHaveLength(7);
    expect(
      new Set(boxes.map(({ y, height }) => Math.round(y + height / 2))).size,
      `${width} px`,
    ).toBe(lines);
    for (const box of boxes) {
      expect(box.width, `${width} px`).toBeGreaterThanOrEqual(44);
      expect(box.height, `${width} px`).toBeGreaterThanOrEqual(44);
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  }
});
