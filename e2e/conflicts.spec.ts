import { expect, test } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";

import { openWith } from "./todos";

test("sorts out a conflict without network, and undoes it with the keyboard", async ({
  page,
  isMobile,
}) => {
  const todo = sampleTodo({ title: "Choisir le carrelage" });
  const copy = sampleTodo({
    title: "Choisir le carrelage gris",
    conflictKind: "edit",
    conflictOf: todo.id,
    conflictAt: "2027-01-13T17:05:00.000Z",
  });
  await openWith(page, { todos: [todo, copy] }, "/boite-de-reception");

  // The list has one version only.
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  const link = page.getByRole("link", { name: /conflits? à trier/i });
  await expect(link).toHaveAccessibleName(
    isMobile ? "1 conflit à trier" : "Conflits à trier 1",
  );
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Conflits à trier",
  );

  const keep = page.getByRole("button", {
    name: "Garder celle-ci Version mise de côté",
  });
  await keep.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Rien à trier" }),
  ).toBeVisible();
  await page.keyboard.press("z");
  await expect(keep).toBeVisible();
  await keep.press("Enter");
  await expect(keep).toBeHidden();
  await expect(link).toBeHidden();

  // Written on the device: still sorted out once the page is opened again.
  await page.goto("/boite-de-reception");
  await expect(page.getByRole("checkbox")).toHaveAccessibleName(
    "Choisir le carrelage gris (Pro)",
  );
  await expect(link).toBeHidden();
});
