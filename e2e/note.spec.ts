import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { signIn, test } from "./auth";
import { openOffline } from "./offline";
import { waitForServiceWorker } from "./service-worker";
import { openWith } from "./todos";

const TITLE = "Relire le compte rendu";

const detailOf = (page: Page) =>
  page.getByRole("region", { name: "Détail du todo" });
const readNote = (page: Page) =>
  detailOf(page).getByRole("region", { name: "Note" });
const writtenNote = (page: Page) =>
  detailOf(page).getByRole("textbox", { name: "Note" });
const open = (page: Page, title = TITLE) =>
  // « , avec une note » may follow.
  page.getByRole("button", { name: new RegExp(`^${title}`) }).click();
/** One is for the mobile, the other for the desktop. */
const ok = (page: Page) =>
  detailOf(page).getByRole("button", { name: /^OK/ }).filter({ visible: true });

test("formats and ticks a note without network, and runs nothing of it", async ({
  page,
  context,
}) => {
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push("dialog");
    void dialog.dismiss();
  });
  page.on("request", (request) => {
    if (new URL(request.url()).hostname === "example.com")
      asked.push(request.url());
  });
  await openWith(
    page,
    { todos: [sampleTodo({ title: TITLE })] },
    "/boite-de-reception",
  );
  await waitForServiceWorker(page);
  await context.setOffline(true);

  await open(page);
  await detailOf(page)
    .getByRole("button", { name: "Ajouter une note" })
    .click();
  await expect(writtenNote(page)).toBeFocused();
  await writtenNote(page).fill(
    [
      "# Comité",
      "- [ ] Lait",
      "- [ ] Pain",
      "",
      "<script>alert(1)</script> <img src=x onerror=alert(1)>",
      "[piège](javascript:alert(1))",
      "![photo](https://example.com/photo.png)",
    ].join("\n"),
  );
  await ok(page).click();

  const note = readNote(page);
  await expect(note.getByRole("heading", { name: "Comité" })).toBeVisible();
  await expect(note).toContainText("<script>alert(1)</script>");
  await expect(note.locator("script, img")).toHaveCount(0);
  await expect(note.getByRole("link")).toHaveText(/^photo/);
  await note.getByText("[piège]").click();
  await expect(writtenNote(page)).toBeFocused();
  await page.keyboard.press("Escape");

  await note.getByRole("checkbox", { name: "Pain" }).click();
  await expect(note.getByRole("checkbox", { name: "Pain" })).toBeChecked();
  await expect(writtenNote(page)).toHaveCount(0);

  await openOffline(page);
  await expect(note.getByRole("checkbox", { name: "Pain" })).toBeChecked();
  await expect(note.getByRole("checkbox", { name: "Lait" })).not.toBeChecked();
  await detailOf(page)
    .getByRole("button", { name: "Modifier la note" })
    .click();
  await expect(writtenNote(page)).toHaveValue(
    /^# Comité\n- \[ \] Lait\n- \[x\] Pain\n\n<script>/,
  );
  expect(asked).toEqual([]);
});

test("takes the height that is left, and is written where it is pressed", async ({
  page,
  isMobile,
}) => {
  // Lower, the note keeps its least height and the whole detail scrolls.
  if (isMobile) await page.setViewportSize({ width: 375, height: 812 });
  const lines = Array.from({ length: 80 }, (_, index) => `Ligne ${index + 1}`);
  await openWith(
    page,
    {
      todos: [
        sampleTodo({ title: TITLE, note: lines.join("\n") }),
        sampleTodo({ title: "Vide" }),
      ],
    },
    "/boite-de-reception",
  );
  const detail = detailOf(page);
  const heightOf = () =>
    page.evaluate(() => document.documentElement.clientHeight);

  await open(page, "Vide");
  const empty = (await detail
    .getByRole("button", { name: "Ajouter une note" })
    .boundingBox())!;
  expect(await heightOf()).toBeLessThan(empty.y + empty.height + 60);
  await page.goBack();

  await open(page);
  const note = readNote(page);
  await expect(note.getByText("Ligne 80")).toBeAttached();
  expect((await note.boundingBox())!.height).toBe(empty.height);
  // The note scrolls alone: the fields above stay.
  expect(
    await detail.evaluate((panel) => panel.scrollHeight - panel.clientHeight),
  ).toBe(0);
  await note.getByText("Ligne 60").scrollIntoViewIfNeeded();
  const scrolled = await note.evaluate((element) => element.scrollTop);
  expect(scrolled).toBeGreaterThan(0);

  await note.getByText("Ligne 60").click();
  const field = writtenNote(page);
  await expect(field).toBeFocused();
  const caret = await field.evaluate((element: HTMLTextAreaElement) => ({
    line: element.value.slice(0, element.selectionStart).split("\n").at(-1),
    fromTop: (element.scrollHeight * 60) / 80 - element.scrollTop,
    height: element.clientHeight,
  }));
  expect(caret.line).toBe("Ligne 60");
  expect(caret.fromTop).toBeGreaterThan(0);
  expect(caret.fromTop).toBeLessThan(caret.height);
  if (isMobile) {
    const title = detail.getByRole("textbox", { name: "Titre" });
    await expect(title).toBeHidden();
    const box = (await field.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(await heightOf());
  } else {
    expect((await field.boundingBox())!.height).toBe(empty.height);
  }
  await page.keyboard.type(" bis");
  await ok(page).click();
  await expect(note.getByText("Ligne 60 bis")).toBeInViewport();
  expect(await note.evaluate((element) => element.scrollTop)).toBe(scrolled);
  await expect(detail.getByRole("textbox", { name: "Titre" })).toBeVisible();

  // « Modifier » goes to the end, which stays in sight over a keyboard.
  await detail.getByRole("button", { name: "Modifier la note" }).click();
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: height - 250 });
  await expect
    .poll(() =>
      field.evaluate(
        (element) =>
          element.scrollHeight - element.clientHeight - element.scrollTop,
      ),
    )
    .toBeLessThan(2);
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  // Escape now closes the detail.
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
});

test("is read formatted on the other device", async ({
  page: phone,
  browser,
  database,
}) => {
  const title = `${randomUUID()}-note`;
  await signIn(phone, database);
  const other = await browser.newContext();
  try {
    await phone.goto("/boite-de-reception");
    await waitForServiceWorker(phone);
    await phone.context().setOffline(true);
    await phone
      .getByRole("button", { name: "Ajouter un todo" })
      .filter({ visible: true })
      .click();
    await phone.getByRole("textbox", { name: "Titre du todo" }).fill(title);
    await phone.keyboard.press("Enter");
    await phone.keyboard.press("Escape");
    await open(phone, title);
    await detailOf(phone)
      .getByRole("button", { name: "Ajouter une note" })
      .click();
    await phone.keyboard.type("## Plan\n**Avant** jeudi\n\n[ ] non");
    await ok(phone).click();
    await expect(readNote(phone).getByRole("heading")).toHaveText("Plan");
    await phone.context().setOffline(false);

    const mac = await other.newPage();
    await signIn(mac, database);
    await mac.goto("/boite-de-reception");
    await open(mac, title);
    const note = readNote(mac);
    await expect(note.getByRole("heading")).toHaveText("Plan");
    await expect(note.locator("strong")).toHaveText("Avant");
  } finally {
    await other.close();
    // The other tests sign in to the same account.
    await database.query(
      "update todos set deleted_at = now() where title = $1",
      [title],
    );
  }
});
