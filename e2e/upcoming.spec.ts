import { expect, test } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { openWith } from "./todos";

test("changes the day of a todo with the keyboard, offline, and keeps it", async ({
  page,
  context,
}) => {
  await page.clock.install({ time: new Date(2027, 0, 14, 10) });
  await openWith(
    page,
    {
      todos: [
        sampleTodo({ title: "Préparer l’entretien", plannedOn: "2027-01-18" }),
        sampleTodo({
          title: "Boucler le budget",
          plannedOn: "2027-01-22",
          dueOn: "2027-01-26",
        }),
        ...Array.from({ length: 20 }, (_, index) =>
          sampleTodo({ title: `Février ${index}`, plannedOn: "2027-02-10" }),
        ),
      ],
    },
    "/a-venir",
  );
  const groups = page.locator("main").getByRole("heading", { level: 2 });
  await expect(groups).toHaveText([
    "Lundi 18 janvier",
    "Vendredi 22 janvier",
    "Mardi 26 janvier",
    "Février",
  ]);
  await context.setOffline(true);

  await page
    .getByRole("button", { name: "Changer le jour : Préparer l’entretien" })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: /Aujourd’hui/ }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Prévu demain, ven. 15")).toBeVisible();
  await expect(groups.first()).toHaveText("Demain, vendredi 15 janvier");
  await expect(groups).toHaveCount(4);

  // The title of the month stays in sight at the end of its rows.
  await page.getByRole("checkbox").last().scrollIntoViewIfNeeded();
  await expect(groups.last()).toBeInViewport();

  await context.setOffline(false);
  await page.reload();
  await expect(groups.first()).toHaveText("Demain, vendredi 15 janvier");
});
