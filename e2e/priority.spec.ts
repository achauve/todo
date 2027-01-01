import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

import { signIn, test } from "./auth";

/**
 * In the titles: the account also holds the todos of the other runs. Ends with
 * a word: after an identifier in « …8de », a « p2 » would be left in the title.
 */
const RUN = `${randomUUID()}-run`;

/** The todos of « Aujourd’hui », in the order of the screen. */
const order = (page: Page) =>
  page
    .getByRole("region", { name: /^Aujourd’hui/ })
    .getByRole("checkbox")
    .evaluateAll((boxes) => boxes.map((box) => box.getAttribute("aria-label")!))
    .then((names) =>
      names
        .filter((name) => name.includes(RUN))
        .map((name) => name.split(" ")[0]),
    );

/** What the other device sent comes with the opening, once it is there. */
const expectOrder = (page: Page, titles: string[]) =>
  expect(async () => {
    await page.reload();
    await expect.poll(() => order(page), { timeout: 2_000 }).toEqual(titles);
  }).toPass();

async function openDetail(page: Page, title: string) {
  await page.getByRole("button", { name: title, exact: true }).click();
  const detail = page.getByRole("region", { name: "Détail du todo" });
  return {
    priority: detail.getByRole("button", { name: /^Priorité/ }),
    close: async () => {
      await page.keyboard.press("Escape");
      await expect(detail).toBeHidden();
    },
  };
}

test("a priority given offline sorts the list of the other device, and comes off as easily", async ({
  page: phone,
  browser,
  database,
}) => {
  await signIn(phone, database);
  await phone
    .getByRole("button", { name: "Ajouter un todo" })
    .filter({ visible: true })
    .click();
  for (const title of [`Un ${RUN}`, `Deux ${RUN}`, `Trois ${RUN} p2`]) {
    await phone.keyboard.type(title);
    await phone.keyboard.press("Enter");
  }
  await phone.keyboard.press("Escape");
  await expect.poll(() => order(phone)).toEqual(["Trois", "Un", "Deux"]);

  const other = await browser.newContext();
  try {
    const mac = await other.newPage();
    await signIn(mac, database);
    await expectOrder(mac, ["Trois", "Un", "Deux"]);

    // With the keyboard alone: the list opens on its first choice.
    await phone.context().setOffline(true);
    const onPhone = await openDetail(phone, `Deux ${RUN}`);
    await onPhone.priority.focus();
    await phone.keyboard.press("Enter");
    await expect(
      phone.getByRole("menuitemradio", { name: "P0 En premier" }),
    ).toBeFocused();
    await phone.keyboard.press("Enter");
    await expect(onPhone.priority).toContainText("P0");
    await onPhone.close();
    expect(await order(phone)).toEqual(["Deux", "Trois", "Un"]);
    await phone.context().setOffline(false);
    await expectOrder(mac, ["Deux", "Trois", "Un"]);

    // Taken off in two clicks, offline too.
    await other.setOffline(true);
    const onMac = await openDetail(mac, `Priorité P0, Deux ${RUN}`);
    await onMac.priority.click();
    await mac.getByRole("menuitemradio", { name: "Sans priorité" }).click();
    await expect(onMac.priority).toContainText("Ajouter");
    await onMac.close();
    expect(await order(mac)).toEqual(["Trois", "Un", "Deux"]);
    await other.setOffline(false);
    await expectOrder(phone, ["Trois", "Un", "Deux"]);
  } finally {
    await other.close();
  }
});
