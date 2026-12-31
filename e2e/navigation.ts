import type { Page } from "@playwright/test";

/** The link of a screen, with or without its count of todos. */
const named = (label: string) => new RegExp(`^${label}( \\d+ todos?)?$`);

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
      .getByRole("link", { name: named(name) })
      .click();
    return;
  }
  const label = isMobile && name === "Boîte de réception" ? "Boîte" : name;
  await page
    .getByRole("navigation", {
      name: name === "Réglages" ? "Compte" : "Écrans",
    })
    .getByRole("link", { name: named(label) })
    .click();
}
