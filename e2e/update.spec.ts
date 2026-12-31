import { expect } from "@playwright/test";

import { openSignedIn } from "./device";
import { secondVersion, test } from "./next-version";
import { waitForServiceWorker } from "./service-worker";

test("a new version waits for « Mettre à jour », then replaces the first one", async ({
  page,
  context,
  deployment,
}) => {
  await openSignedIn(page, "/a-venir");
  await waitForServiceWorker(page);
  const button = page.getByRole("button", { name: "Mettre à jour" });
  await expect(page.getByText("Hors ligne.").first()).toBeAttached();
  await expect(button).toHaveCount(0);

  // Put online while the application is open: found when it is opened again.
  deployment.release();
  await page.reload();
  await expect(page.getByText("Nouvelle version disponible.")).toBeVisible();
  await expect(secondVersion(page)).toHaveCount(0);

  // It is on the device already: the network is not needed any more.
  await context.setOffline(true);
  await button.click();
  await expect(secondVersion(page)).toHaveCount(1);
  await expect(page).toHaveURL("/a-venir");
  await expect(
    page.getByRole("heading", { level: 1, name: "À venir" }),
  ).toBeVisible();
  await expect(button).toHaveCount(0);
});
