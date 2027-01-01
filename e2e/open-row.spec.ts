import { expect, test, type Locator, type Page } from "@playwright/test";

import { sampleProject, sampleTodo } from "../src/lib/model/samples";

import { openWith } from "./todos";

const TODAY = "2027-01-14";
const TITLE = "Relire le devis";

test.beforeEach(({ page }) =>
  page.clock.install({ time: new Date(2027, 0, 14, 10) }),
);

const detailOf = (page: Page) =>
  page.getByRole("region", { name: "Détail du todo" });
const checkboxOf = (page: Page) =>
  page.getByRole("checkbox", { name: `${TITLE} (Pro)` });
const rowOf = (page: Page) =>
  page.getByRole("listitem").filter({ hasText: TITLE });

async function openList(page: Page): Promise<Locator> {
  const project = sampleProject({ name: "Budget 2027", space: "pro" });
  await openWith(page, {
    projects: [project],
    todos: [
      sampleTodo({
        title: TITLE,
        space: null,
        projectId: project.id,
        plannedOn: TODAY,
        dueOn: "2027-01-29",
        note: "Comparer avec celui de Camille",
      }),
    ],
  });
  await expect(checkboxOf(page)).toBeVisible();
  // The message that the device is offline moves the list as it comes.
  await expect(
    page.getByText(/^Hors ligne/).filter({ visible: true }),
  ).toBeVisible();
  return rowOf(page);
}

/** With the finger or the mouse, as the device has. */
async function press(page: Page, isMobile: boolean, x: number, y: number) {
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function pressOn(page: Page, isMobile: boolean, target: Locator) {
  const box = (await target.boundingBox())!;
  await press(page, isMobile, box.x + box.width / 2, box.y + box.height / 2);
}

/** Time for a detail opened by mistake to show. */
async function expectClosed(page: Page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await expect(page).not.toHaveURL(/todo=/);
  await expect(detailOf(page)).toHaveCount(0);
}

test("opens the detail from anywhere in the row", async ({
  page,
  isMobile,
}) => {
  const row = await openList(page);
  const close = async () => {
    await page.keyboard.press("Escape");
    await expect(detailOf(page)).toHaveCount(0);
  };
  for (const text of ["Budget 2027", "ven. 29"]) {
    await pressOn(page, isMobile, row.getByText(text));
    await expect(detailOf(page)).toBeFocused();
    await close();
    // As when the title is pressed.
    await expect(
      page.getByRole("button", { name: TITLE }).first(),
    ).toBeFocused();
  }
  // Where nothing is written: between two columns, or under the buttons.
  const box = (await row.boundingBox())!;
  const due = (await row.getByText("ven. 29").boundingBox())!;
  await press(
    page,
    isMobile,
    isMobile ? box.x + box.width - 60 : due.x - 8,
    due.y + due.height / 2,
  );
  await expect(detailOf(page)).toBeVisible();
});

test("opens the detail from the excerpt of a note found", async ({
  page,
  isMobile,
}) => {
  await openList(page);
  await page.goto("/recherche");
  await page.getByRole("searchbox").fill("camille");
  await pressOn(page, isMobile, page.getByText(/Comparer avec/));
  await expect(detailOf(page)).toBeVisible();
});

test("keeps the effect of the checkbox and of the buttons", async ({
  page,
  isMobile,
}) => {
  const row = await openList(page);
  await pressOn(page, isMobile, row.getByRole("button", { name: /^Reporter/ }));
  await expect(page.getByRole("menu")).toBeVisible();
  // The press that closes the menu lands on the row.
  const due = (await row.getByText("ven. 29").boundingBox())!;
  await press(page, isMobile, due.x + 4, due.y + due.height / 2);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expectClosed(page);

  await pressOn(page, isMobile, checkboxOf(page));
  await expect(page.getByText(`Fait : ${TITLE}`)).toBeVisible();
  await expectClosed(page);
});

test("does nothing next to the checkbox", async ({ page, isMobile }) => {
  await openList(page);
  const row = (await rowOf(page).boundingBox())!;
  const box = (await checkboxOf(page).boundingBox())!;
  if (isMobile) {
    await press(page, isMobile, box.x + 20, row.y + row.height - 4);
  } else {
    // Missed: pressed on it, let go next to it.
    await page.mouse.move(box.x + 8, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 300, box.y + box.height / 2);
    await page.mouse.up();
  }
  await expectClosed(page);
  await expect(checkboxOf(page)).not.toBeChecked();
});

test("shows a hand where the row opens, and lets its text be selected", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "A gesture of the mouse");
  const row = await openList(page);
  const cursorAt = (x: number, y: number) =>
    page.evaluate(
      ([left, top]) =>
        getComputedStyle(document.elementFromPoint(left!, top!)!).cursor,
      [x, y],
    );
  const box = (await row.boundingBox())!;
  const project = (await row.getByText("Budget 2027").boundingBox())!;
  const y = project.y + project.height / 2;
  for (const x of [box.x + 40, project.x + 4, project.x - 10]) {
    expect(await cursorAt(x, y)).toBe("pointer");
  }
  expect(await cursorAt(box.x + 2, box.y + 1)).toBe("default");

  await page.mouse.move(project.x + 1, y);
  await page.mouse.down();
  await page.mouse.move(project.x + project.width - 1, y, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()?.toString())).toContain(
    "udget",
  );
  await expectClosed(page);
  // The next click drops the selection, and opens.
  await page.mouse.click(project.x + 20, y);
  await expect(detailOf(page)).toBeVisible();
});

test("keeps one button to open the detail", async ({ page }) => {
  const row = await openList(page);
  await expect(row.getByRole("button")).toHaveCount(2);
  await expect(row.getByRole("checkbox")).toHaveCount(1);
});
