import { expect, test } from "@playwright/test";

import { openSignedIn } from "./device";
import { goTo } from "./navigation";
import { openOffline } from "./offline";
import { waitForServiceWorker } from "./service-worker";

test("creates, fills, moves, archives and deletes a project without network", async ({
  page,
  context,
  isMobile,
}) => {
  await openSignedIn(page, "/projets");
  await waitForServiceWorker(page);
  await context.setOffline(true);

  await page.getByRole("button", { name: "Nouveau projet" }).click();
  await expect(page.getByRole("textbox", { name: "Nom" })).toBeFocused();
  await page.keyboard.type("Vacances");
  await page.keyboard.press("Enter");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Vacances");

  // From the screen of a project, a todo goes in it.
  await page
    .getByRole("main")
    .getByRole("button", { name: "Ajouter un todo" })
    .click();
  await page.keyboard.type("Réserver le train");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  const box = page
    .getByRole("region", { name: "À faire 1" })
    .getByRole("checkbox");
  await expect(box).toHaveAccessibleName("Réserver le train (Pro)");

  const choose = async (name: string) => {
    await page.getByRole("button", { name: "Actions du projet" }).click();
    await page.getByRole("menuitem", { name }).click();
  };
  await choose("Renommer ou changer d’espace");
  await page.getByRole("dialog").getByText("Perso", { exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(box).toHaveAccessibleName("Réserver le train (Perso)");
  await expect(
    page.getByRole("button", { name: "Actions du projet" }),
  ).toBeFocused();

  // The address holds the project, and opens without network too.
  await openOffline(page);
  await expect(title).toHaveText("Vacances");
  await expect(box).toBeVisible();

  await choose("Archiver");
  await expect(page.getByRole("button", { name: "Annuler" })).toBeFocused();
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  await expect(title).toHaveText("Projets");
  await expect(page.getByText("Vacances est archivé")).toBeVisible();
  await page.getByRole("button", { name: /^Archivés/ }).click();
  const archived = page
    .getByRole("region", { name: "Archivés" })
    .getByRole("link", { name: /^Vacances/ });
  if (isMobile) {
    expect((await archived.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
  }
  await page.getByRole("button", { name: "Désarchiver Vacances" }).click();

  // Not its link among the archived ones, which is still there for a moment.
  await page
    .getByRole("region", { name: "Perso" })
    .getByRole("link", { name: /^Vacances/ })
    .click();
  await choose("Supprimer");
  await page.getByRole("button", { name: "Supprimer le projet" }).click();
  await expect(page.getByText("Vacances est supprimé")).toBeVisible();

  // Its todo stays, without a project nor a date: in the inbox.
  await goTo(page, isMobile, "Boîte de réception");
  await expect(
    page.getByRole("checkbox", { name: "Réserver le train (Perso)" }),
  ).toBeVisible();
});
