import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { newId } from "@/lib/model/ids";
import { sampleTodo } from "@/lib/model/samples";

import { createLocalDb, type LocalDb } from "./db";
import {
  applyRefusal,
  openDevice,
  readDeviceState,
  signOutDevice,
} from "./device";
import { deleteTodo } from "./gestures";
import { saveTypedText, writeTypedTexts } from "./typed-texts";
import {
  clearTypedTexts,
  keepTypedText,
  readTypedTexts,
} from "./typed-texts-store";

const TODO = sampleTodo({ title: "Relire le devis", note: null });
const { id } = TODO;

let db: LocalDb;
beforeEach(async () => {
  db = createLocalDb(`typed-${newId()}`);
  await openDevice(db, "camille@example.test");
  await db.todos.add(TODO);
});
afterEach(async () => {
  vi.restoreAllMocks();
  clearTypedTexts();
  await db.delete();
});

it("keeps the last text typed in each field until it is written", async () => {
  keepTypedText(id, "title", "Relire le b");
  keepTypedText(id, "title", "Relire le bail");
  keepTypedText(id, "note", "Page 2");
  expect(readTypedTexts()).toMatchObject([
    { field: "title", text: "Relire le bail" },
    { field: "note", text: "Page 2" },
  ]);
  await saveTypedText(db, id, "title", "Relire le bail");
  expect(readTypedTexts()).toMatchObject([{ field: "note" }]);
});

it("keeps what was typed while the text before was being written", async () => {
  keepTypedText(id, "title", "Relire");
  const saving = saveTypedText(db, id, "title", "Relire");
  keepTypedText(id, "title", "Relire le bail");
  await saving;
  expect(readTypedTexts()).toMatchObject([{ text: "Relire le bail" }]);
});

it("writes what a closed page left, at the time it was typed, once", async () => {
  keepTypedText(id, "title", "Relire le bail");
  keepTypedText(id, "note", "Page 2");
  const { at } = readTypedTexts()[0]!;
  await writeTypedTexts(db);
  await writeTypedTexts(db);
  expect(await db.todos.get(id)).toMatchObject({
    title: "Relire le bail",
    note: "Page 2",
  });
  expect(await db.mutations.orderBy("seq").toArray()).toMatchObject([
    { actedAt: at, fields: { title: "Relire le bail" } },
    { fields: { note: "Page 2" } },
  ]);
  expect(readTypedTexts()).toEqual([]);
});

it("never keeps an empty title, unlike an empty note", () => {
  keepTypedText(id, "title", "Relire le bail");
  keepTypedText(id, "title", "  ");
  keepTypedText(id, "note", "");
  expect(readTypedTexts()).toMatchObject([{ field: "note", text: "" }]);
});

it("writes again a text that the database refused", async () => {
  keepTypedText(id, "title", "Relire le bail");
  const refused = vi
    .spyOn(db, "transaction")
    .mockRejectedValue(new DOMException("Full", "QuotaExceededError"));
  await expect(
    saveTypedText(db, id, "title", "Relire le bail"),
  ).rejects.toThrow("Full");
  await writeTypedTexts(db);
  expect(readTypedTexts()).toHaveLength(1);
  refused.mockRestore();
  await writeTypedTexts(db);
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
  expect(readTypedTexts()).toEqual([]);
});

it("writes nothing over a deletion, nor for a todo that is not there", async () => {
  await deleteTodo(db, id);
  keepTypedText(id, "title", "Relire le bail");
  keepTypedText(newId(), "title", "Autre");
  await writeTypedTexts(db);
  expect((await db.todos.get(id))?.title).toBe("Relire le devis");
  expect(await db.mutations.count()).toBe(1);
  expect(readTypedTexts()).toEqual([]);
});

it("waits for the next sign-in after a refused session", async () => {
  const device = await readDeviceState(db);
  if (device.lock !== "open") throw new Error("The device must be open");
  keepTypedText(id, "title", "Relire le bail");
  await applyRefusal(db, device.signInId, { wipe: false });
  await writeTypedTexts(db);
  expect(readTypedTexts()).toHaveLength(1);
  await openDevice(db, "camille@example.test");
  await writeTypedTexts(db);
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
});

it("leaves nothing behind once signed out", async () => {
  keepTypedText(id, "title", "Relire le bail");
  await signOutDevice(db);
  expect(window.localStorage.getItem("todo.typed-texts")).toBeNull();
  // Typed meanwhile in another tab.
  keepTypedText(id, "title", "Relire le bail");
  await openDevice(db, "lou@example.test");
  expect(readTypedTexts()).toEqual([]);
});

it("goes on without the storage of the browser", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  keepTypedText(id, "title", "Relire le bail");
  await saveTypedText(db, id, "title", "Relire le bail");
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
});
