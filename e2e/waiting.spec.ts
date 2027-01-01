import { expect, test } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { goTo } from "./navigation";
import { waitForServiceWorker } from "./service-worker";
import { openWith } from "./todos";

test("takes a waiting todo back with the keyboard, offline", async ({
  page,
  context,
  isMobile,
}) => {
  await page.clock.install({ time: new Date(2027, 0, 14, 10) });
  await openWith(
    page,
    {
      todos: [
        sampleTodo({
          title: "Devis du menuisier",
          status: "waiting",
          statusAt: new Date(2026, 11, 22, 10).toISOString(),
        }),
        sampleTodo({
          title: "Accord sur le contrat",
          plannedOn: "2027-01-14",
          status: "waiting",
          statusAt: new Date(2027, 0, 5, 10).toISOString(),
        }),
      ],
    },
    "/en-attente",
  );
  const boxes = page.getByRole("checkbox");
  await expect(boxes).toHaveCount(2);
  await expect(page.getByText("23 jours")).toBeVisible();
  await waitForServiceWorker(page);
  await context.setOffline(true);

  const resume = page.getByRole("button", {
    name: "Reprendre : Accord sur le contrat",
  });
  const box = (await resume.boundingBox())!;
  if (isMobile) expect(box.height).toBeGreaterThanOrEqual(44);
  await resume.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Repris, à retrouver dans Aujourd’hui"),
  ).toBeVisible();
  await expect(boxes).toHaveCount(1);
  await expect(boxes).toBeFocused();

  await goTo(page, isMobile, "Aujourd’hui");
  await expect(
    page.getByRole("checkbox", { name: "Accord sur le contrat (Pro)" }),
  ).toBeVisible();
});
