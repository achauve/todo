import type { Page } from "@playwright/test";

/** Goes to a screen as a person does: sidebar, tabs, or the menu « Plus ». */
export async function goTo(
  page: Page,
  isMobile: boolean,
  name: string,
): Promise<void> {
  const navigation = page.getByRole("navigation", { name: "Écrans" });
  if (isMobile && ["En attente", "Terminés", "Réglages"].includes(name)) {
    await navigation.getByRole("button", { name: "Plus" }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name, exact: true })
      .click();
    return;
  }
  const label = isMobile && name === "Boîte de réception" ? "Boîte" : name;
  await page
    .getByRole("navigation", {
      name: name === "Réglages" ? "Compte" : "Écrans",
    })
    .getByRole("link", { name: label, exact: true })
    .click();
}
