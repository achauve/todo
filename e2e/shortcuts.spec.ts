import { expect, test } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { waitForServiceWorker } from "./service-worker";
import { openWith } from "./todos";

test.skip(({ isMobile }) => isMobile, "The shortcuts are for a keyboard.");

test("goes through the day from the keyboard, offline", async ({
  page,
  context,
}) => {
  await page.clock.install({ time: new Date(2027, 0, 14, 10) });
  await openWith(page, {
    todos: [
      // Noted one after the other, or their order would change at each run.
      sampleTodo({
        title: "Appeler la banque",
        plannedOn: "2027-01-14",
        notedAt: new Date(2027, 0, 4, 9).toISOString(),
      }),
      sampleTodo({
        title: "Relire le contrat",
        plannedOn: "2027-01-14",
        notedAt: new Date(2027, 0, 4, 10).toISOString(),
      }),
    ],
  });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  const title = (name: string) =>
    page.getByRole("main").getByRole("button", { name, exact: true });
  const press = (...keys: string[]) =>
    keys.reduce(
      (before, key) => before.then(() => page.keyboard.press(key)),
      Promise.resolve(),
    );
  await expect(title("Relire le contrat")).toBeVisible();

  // The detail opens and closes, and the focus is where it was.
  await press("ArrowDown", "Enter");
  const detail = page.getByRole("region", { name: "Détail du todo" });
  await expect(detail).toBeVisible();
  await press("Escape");
  await expect(detail).toBeHidden();
  await expect(title("Appeler la banque")).toBeFocused();

  // Postponed, the next one takes the focus.
  await press("d");
  await expect(page.getByText(/^Reporté à demain/)).toBeVisible();
  await expect(title("Relire le contrat")).toBeFocused();
  await press("z");
  await expect(title("Appeler la banque")).toBeVisible();

  await press("r");
  await expect(page.getByRole("menu")).toBeVisible();
  await press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await press("w");
  await press("g", "w");
  await expect(page).toHaveURL("/en-attente");
  await expect(title("Relire le contrat")).toBeVisible();

  // The list left behind does not take the arrows.
  await press("ArrowDown");
  await expect(title("Relire le contrat")).toBeFocused();
  await press("f", "f");
  await expect(
    page.getByRole("button", { name: "Perso", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await press("f");

  // « / » is not typed in the field it opens, where a letter is a letter.
  await press("/");
  const field = page.getByRole("searchbox");
  await expect(field).toBeFocused();
  await page.keyboard.type("gaffe ?");
  await expect(field).toHaveValue("gaffe ?");
  await press("Escape");
  await expect(page).toHaveURL("/en-attente");

  await press("?");
  const help = page.getByRole("dialog", { name: "Raccourcis clavier" });
  await expect(help).toBeVisible();
  await press("Escape");
  await expect(help).toBeHidden();
});
