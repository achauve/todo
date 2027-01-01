import { expect, test, type Locator } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { goTo } from "./navigation";
import { openWith } from "./todos";

const NOW = new Date(2027, 0, 14, 10);
const TODAY = "2027-01-14";
const YESTERDAY = "2027-01-13";

/** Slides a finger over a row, or over a panel. */
async function slide(row: Locator, x: number, y = 0): Promise<void> {
  await row.evaluate(
    (element, [dx, dy]) => {
      const { left, top, width } = element.getBoundingClientRect();
      const at = (step: number) => ({
        bubbles: true,
        cancelable: true,
        pointerType: "touch",
        isPrimary: true,
        pointerId: 1,
        clientX: left + width - 60 + dx! * step,
        clientY: top + 20 + dy! * step,
      });
      const send = (type: string, step: number) =>
        element.dispatchEvent(new PointerEvent(type, at(step)));
      // No pointer is really down: there is nothing to capture.
      Element.prototype.setPointerCapture = () => {};
      send("pointerdown", 0);
      for (let step = 1; step <= 5; step++) send("pointermove", step / 5);
      send("pointerup", 1);
    },
    [x, y],
  );
}

test.beforeEach(({ page }) => page.clock.install({ time: NOW }));

test("ticks offline, and finds it done once opened again", async ({ page }) => {
  await openWith(page, {
    todos: [
      sampleTodo({ title: "Appeler Paul", plannedOn: TODAY }),
      sampleTodo({ title: "Payer la cantine", dueOn: TODAY }),
    ],
  });
  await page.getByRole("checkbox", { name: "Appeler Paul (Pro)" }).click();
  await expect(page.getByText("Fait : Appeler Paul")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Payer la cantine (Pro)" }),
  ).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.getByRole("button", { name: "Faits aujourd’hui 1" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Appeler Paul (Pro)" }),
  ).toBeChecked();
});

test("postpones from the menu, the keyboard staying in the list", async ({
  page,
}) => {
  await openWith(page, {
    todos: ["Un", "Deux", "Trois"].map((title, index) =>
      sampleTodo({ title, plannedOn: `2027-01-1${index}` }),
    ),
  });
  await page.getByRole("button", { name: "Reporter : Deux" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Reporter : Deux" }),
  ).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: /Aujourd’hui/ }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: /Demain/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Reporté à demain, ven. 15")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Trois (Pro)" }),
  ).toBeFocused();
  await page.keyboard.press("z");
  await expect(
    page.getByRole("checkbox", { name: "Deux (Pro)" }),
  ).toBeVisible();
});

test("keeps the keys N and Z for the screen in front", async ({ page }) => {
  await openWith(page, {
    todos: [
      sampleTodo({ title: "Appeler Paul", plannedOn: TODAY }),
      sampleTodo({ title: "Payer Léa", plannedOn: TODAY }),
    ],
  });
  await page.getByRole("button", { name: "Reporter : Appeler Paul" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Payer Léa (Pro)" }).click();
  await page.keyboard.press("n");
  const panel = page.getByRole("dialog", { name: "Ajouter un todo" });
  await panel.getByRole("button", { name: "Demain" }).focus();
  await page.keyboard.press("z");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByRole("checkbox", { name: "Payer Léa (Pro)" }),
  ).toBeChecked();
  await page.keyboard.press("z");
  await expect(
    page.getByRole("checkbox", { name: "Payer Léa (Pro)" }),
  ).not.toBeChecked();
});

test("postpones to a day chosen in the calendar", async ({ page }) => {
  await openWith(page, {
    todos: [sampleTodo({ title: "Appeler Paul", plannedOn: TODAY })],
  });
  await page.getByRole("button", { name: "Reporter : Appeler Paul" }).click();
  await page.getByRole("menuitem", { name: "Choisir une date" }).click();
  await expect(
    page.getByRole("button", { name: "jeudi 14 janvier", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Reporté au jeu. 21")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Rien de prévu aujourd’hui" }),
  ).toBeVisible();
});

test("slides a row to tomorrow, and only when it goes far enough", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "A gesture of the finger");
  await openWith(page, {
    todos: [sampleTodo({ title: "Appeler Paul", plannedOn: YESTERDAY })],
  });
  const checkbox = page.getByRole("checkbox", { name: "Appeler Paul (Pro)" });
  const row = checkbox.locator("..");
  await slide(row, -40);
  await slide(row, 120);
  await slide(row, -60, 200);
  await expect(page.getByText(/^Reporté/)).toHaveCount(0);
  await expect(checkbox).not.toBeChecked();
  await slide(row, -120);
  await expect(page.getByText("Reporté à demain, ven. 15")).toBeVisible();
  await expect(checkbox).toHaveCount(0);
});

test("leaves the todo alone when a finger slides over its panels", async ({
  page,
}) => {
  await openWith(page, {
    todos: [sampleTodo({ title: "Appeler Paul", plannedOn: YESTERDAY })],
  });
  await page.getByRole("button", { name: "Reporter : Appeler Paul" }).click();
  await slide(page.getByRole("menu"), -120);
  await page.getByRole("menuitem", { name: "Choisir une date" }).click();
  const calendar = page.getByRole("dialog");
  await slide(calendar, -120);
  await expect(page.getByText(/^Reporté/)).toHaveCount(0);
  await calendar
    .getByRole("button", { name: "lundi 18 janvier", exact: true })
    .click();
  await expect(page.getByText("Reporté au lun. 18")).toBeVisible();
});

test("has targets a finger can hit, and fits a narrow screen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The size of an iPhone");
  await page.setViewportSize({ width: 320, height: 640 });
  await openWith(page, {
    todos: [
      sampleTodo({
        title: `Relire https://example.test/${"tres-long-".repeat(12)}`,
        plannedOn: YESTERDAY,
        note: "Avec une note",
      }),
    ],
  });
  const targets = page.locator("main").locator('button, a, [role="checkbox"]');
  await expect(page.getByRole("checkbox")).toBeVisible();
  for (const target of await targets.filter({ visible: true }).all()) {
    const box = (await target.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test("goes to the next day at midnight", async ({ page }) => {
  await openWith(page, {
    todos: [sampleTodo({ title: "Appeler Paul", plannedOn: TODAY })],
  });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Aujourd’hui jeudi 14 janvier",
  );
  await page.clock.fastForward("14:00:01");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Aujourd’hui vendredi 15 janvier",
  );
  await expect(
    page.getByRole("region", { name: /^En retard 1/ }),
  ).toBeVisible();
});

test("follows a todo from the empty day to the next one, offline", async ({
  page,
  context,
  isMobile,
}) => {
  await openWith(page, {
    todos: [sampleTodo({ title: "Appeler Paul", plannedOn: "2027-01-18" })],
  });
  await expect(page.getByText(/^Prochain todo/)).toHaveText(
    "Prochain todo : lundi 18 janvier, « Appeler Paul ».",
  );
  await context.setOffline(true);
  // The application comes back to the foreground four days later.
  await page.clock.setSystemTime(new Date(2027, 0, 18, 8));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByRole("checkbox", { name: "Appeler Paul (Pro)" }),
  ).toBeVisible();
  const today = page
    .getByRole("navigation", { name: "Écrans" })
    .filter({ visible: true })
    .getByRole("link", { name: "Aujourd’hui" });
  await expect(today).toHaveAccessibleName("Aujourd’hui 1 todo");
  await page.getByRole("checkbox", { name: "Appeler Paul (Pro)" }).click();
  await expect(today).toHaveAccessibleName("Aujourd’hui");
  await context.setOffline(false);
  await goTo(page, isMobile, "À venir");
});
