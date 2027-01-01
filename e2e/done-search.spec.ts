import { expect, test } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { goTo } from "./navigation";
import { waitForServiceWorker } from "./service-worker";
import { openWith } from "./todos";

test("finds a todo by its note, offline, and comes back", async ({
  page,
  context,
  isMobile,
}) => {
  await page.clock.install({ time: new Date(2027, 0, 14, 10) });
  await openWith(
    page,
    {
      todos: [
        sampleTodo({ title: "Le calendrier", note: "Vu à la Réunion du 12." }),
        sampleTodo({
          title: "Clôturer le budget",
          status: "done",
          statusAt: new Date(2026, 11, 24, 10).toISOString(),
        }),
      ],
    },
    "/a-venir",
  );
  await waitForServiceWorker(page);
  await context.setOffline(true);

  await page.getByRole("link", { name: "Rechercher" }).click();
  const field = page.getByRole("searchbox");
  await expect(field).toBeFocused();
  await page.keyboard.type("reunion");
  await expect(
    page.getByRole("checkbox", { name: "Le calendrier (Pro)" }),
  ).toBeVisible();
  await expect(page.locator("mark")).toHaveText("Réunion");

  // Escape closes the detail first, and the results are still there.
  const detail = page.getByRole("region", { name: "Détail du todo" });
  await page.getByRole("button", { name: /^Le calendrier/ }).click();
  await expect(detail).toBeVisible();
  if (!isMobile) {
    await expect(page.getByRole("button", { name: "Fermer" })).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await expect(field).toHaveValue("reunion");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/a-venir");

  await goTo(page, isMobile, "Terminés");
  await expect(
    page.getByRole("heading", { name: "Décembre 2026" }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", { name: "Clôturer le budget (Pro)" })
    .focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByText("Remis à faire, dans Boîte de réception"),
  ).toBeVisible();
});
