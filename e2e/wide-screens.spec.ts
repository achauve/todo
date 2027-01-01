import { expect, test, type Locator, type Page } from "@playwright/test";

import { sampleProject, sampleTodo } from "../src/lib/model/samples";

import { openWith } from "./todos";

const NOW = new Date(2027, 0, 14, 10);
const TODAY = "2027-01-14";
/** Between the content and the edge of the screen. */
const MARGIN = 24;
/** Where the screens stopped before, with nothing on their right. */
const WIDTHS = [1440, 1920, 2560];

test.skip(({ isMobile }) => isMobile, "The screens of a desktop");

const box = async (locator: Locator) => (await locator.boundingBox())!;
const right = async (locator: Locator) => {
  const { x, width } = await box(locator);
  return x + width;
};

async function resize(page: Page, width: number) {
  await page.setViewportSize({ width, height: 1000 });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await overflow(), `overflow at ${width} px`).toBeLessThanOrEqual(0);
}

test("fills a large screen with the list, alone and next to the detail", async ({
  page,
}) => {
  await page.clock.install({ time: NOW });
  const project = sampleProject({ name: "Refonte du site", space: "pro" });
  const title = "Préparer la présentation des résultats ".repeat(6).trim();
  await openWith(page, {
    projects: [project],
    todos: [
      sampleTodo({
        title,
        plannedOn: TODAY,
        dueOn: "2027-01-28",
        space: null,
        projectId: project.id,
      }),
      sampleTodo({ title: "Appeler Paul", plannedOn: TODAY }),
    ],
  });
  const main = page.getByRole("main");
  const row = main.getByRole("listitem").filter({ hasText: title });
  const due = row.getByText("jeu. 28");
  const inProject = row.getByText("Refonte du site");
  const postpone = row.getByRole("button", { name: /^Reporter/ });
  const search = main.getByRole("link", { name: "Rechercher" });
  const detail = page.getByRole("region", { name: "Détail du todo" });

  // As before, up to 1280 px.
  await resize(page, 1280);
  await expect(due).toBeVisible();
  expect((await box(row)).width).toBe(1000);
  expect((await box(due)).x - (await box(inProject)).x).toBe(256);

  for (const width of WIDTHS) {
    await resize(page, width);
    for (const end of [row, postpone, search]) {
      expect(await right(end), `${width} px`).toBeCloseTo(width - MARGIN, 0);
    }
  }

  // The widths go down, to end where the detail leaves the list less room.
  await row.getByRole("button", { name: title, exact: true }).click();
  await expect(detail).toBeVisible();
  for (const [width, detailWidth] of [
    [2560, 672],
    [1920, 600],
    [1440, 450],
    [1280, 400],
  ] as const) {
    await resize(page, width);
    expect((await box(detail)).width, `${width} px`).toBe(detailWidth);
    expect(await right(detail), `${width} px`).toBe(width);
    expect(await right(row), `${width} px`).toBe(width - detailWidth - MARGIN);
    await expect(due).toBeVisible();
    for (const extra of [inProject, postpone, search]) {
      await expect(extra).toBeVisible({ visible: width >= 1800 });
    }
  }

  // R answers where its button shows, and hangs the menu to the row.
  const menu = page.getByRole("menu");
  await row.getByRole("button", { name: title, exact: true }).focus();
  await page.keyboard.press("r");
  await expect(menu).toHaveCount(0);
  await resize(page, 1920);
  await page.keyboard.press("r");
  await expect(menu).toBeVisible();
  await expect.poll(() => right(menu)).toBeCloseTo(1920 - 600 - MARGIN, 0);
});

test("puts the other screens in columns on a large screen", async ({
  page,
}) => {
  await page.clock.install({ time: NOW });
  const conflicts = [1, 2, 3].flatMap((number) => {
    const todo = sampleTodo({ title: `Choisir le carrelage ${number}` });
    return [
      todo,
      sampleTodo({
        title: `Choisir le carrelage gris ${number}`,
        conflictKind: "edit",
        conflictOf: todo.id,
        conflictAt: "2027-01-13T17:05:00.000Z",
      }),
    ];
  });
  await openWith(
    page,
    {
      projects: [
        sampleProject({ name: "Refonte du site", space: "pro" }),
        sampleProject({ name: "Vacances", space: "perso" }),
        sampleProject({ name: "Ancien", space: "pro", archived: true }),
      ],
      todos: conflicts,
    },
    "/projets",
  );
  const main = page.getByRole("main");
  /** How many of these are on each line. */
  const lines = async (sections: Locator) => {
    const tops = (await Promise.all((await sections.all()).map(box))).map(
      ({ y }) => Math.round(y),
    );
    return [...new Set(tops)].map(
      (top) => tops.filter((other) => other === top).length,
    );
  };
  const screens = [
    ["/projets", /^(Pro|Perso|Archivés)$/, [2, 1], [3], [3]],
    ["/reglages", /^(Compte|Appareils|Clavier)/, [2, 1], [3], [3]],
    ["/conflits", /^Choisir/, [1, 1, 1], [2, 1], [3]],
  ] as const;
  for (const [path, name, ...expected] of screens) {
    await page.goto(path);
    const sections = main.getByRole("region", { name });
    await expect(sections).toHaveCount(3);
    await resize(page, 1280);
    expect(await lines(sections), `${path} at 1280 px`).toEqual([1, 1, 1]);
    for (const [index, width] of WIDTHS.entries()) {
      await resize(page, width);
      expect(await lines(sections), `${path} at ${width} px`).toEqual(
        expected[index],
      );
    }
  }
});
