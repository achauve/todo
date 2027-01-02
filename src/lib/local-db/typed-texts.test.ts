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
import { deleteTodo, updateTodo } from "./gestures";
import { saveTypedText, writeTypedTexts } from "./typed-texts";
import {
  TAB,
  clearTypedTexts,
  keepTypedText,
  readTypedTexts,
} from "./typed-texts-store";

const TODO = sampleTodo({ title: "Relire le devis", note: null });
const { id } = TODO;

/** What this tab keeps becomes what another one left. */
function moveToTab(tab: string): void {
  for (const typed of readTypedTexts()) {
    window.localStorage.removeItem(`todo.typed.${TAB}.${id}.${typed.field}`);
    window.localStorage.setItem(
      `todo.typed.${tab}.${id}.${typed.field}`,
      JSON.stringify({ ...typed, tab }),
    );
  }
}

/** The locks of the browser, one holder at a time. `close` frees one. */
function stubLocks() {
  const held = new Map<string, Promise<unknown>>();
  const request = (name: string, work: () => Promise<unknown>) => {
    const result = (held.get(name) ?? Promise.resolve()).then(work);
    held.set(name, result);
    return result;
  };
  vi.stubGlobal(
    "navigator",
    Object.assign(Object.create(navigator), { locks: { request } }),
  );
  return {
    /** Opens another tab. Returns what closes it. */
    open(tab: string): () => void {
      let close = () => {};
      void request(
        `todo:typing:${tab}`,
        () => new Promise<void>((resolve) => (close = resolve)),
      );
      return () => close();
    },
  };
}

let db: LocalDb;
beforeEach(async () => {
  db = createLocalDb(`typed-${newId()}`);
  await openDevice(db, "camille@example.test");
  await db.todos.add(TODO);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearTypedTexts();
  await db.delete();
});

it("keeps the last text typed in each field until it is written", async () => {
  keepTypedText(TODO, "title", "Relire le b");
  keepTypedText(TODO, "title", "Relire le bail");
  keepTypedText(TODO, "note", "Page 2");
  expect(readTypedTexts()).toMatchObject([
    { field: "title", text: "Relire le bail" },
    { field: "note", text: "Page 2" },
  ]);
  await saveTypedText(db, id, "title", "Relire le bail");
  expect(readTypedTexts()).toMatchObject([{ field: "note" }]);
});

it("keeps what was typed while the text before was being written", async () => {
  keepTypedText(TODO, "title", "Relire");
  const saving = saveTypedText(db, id, "title", "Relire");
  keepTypedText(TODO, "title", "Relire le bail");
  await saving;
  expect(readTypedTexts()).toMatchObject([{ text: "Relire le bail" }]);
});

it("writes what a closed page left, at the time it was typed, once", async () => {
  keepTypedText(TODO, "title", "Relire le bail");
  keepTypedText(TODO, "note", "Page 2");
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
  keepTypedText(TODO, "title", "Relire le bail");
  keepTypedText(TODO, "title", "  ");
  keepTypedText(TODO, "note", "");
  expect(readTypedTexts()).toMatchObject([{ field: "note", text: "" }]);
});

it("writes again a text that the database refused", async () => {
  keepTypedText(TODO, "title", "Relire le bail");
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
  keepTypedText(TODO, "title", "Relire le bail");
  keepTypedText(sampleTodo(), "title", "Autre");
  await writeTypedTexts(db);
  expect((await db.todos.get(id))?.title).toBe("Relire le devis");
  expect(await db.mutations.count()).toBe(1);
  expect(readTypedTexts()).toEqual([]);
});

it("waits for the next sign-in after a refused session", async () => {
  const device = await readDeviceState(db);
  if (device.lock !== "open") throw new Error("The device must be open");
  keepTypedText(TODO, "title", "Relire le bail");
  await applyRefusal(db, device.signInId, { wipe: false });
  await writeTypedTexts(db);
  expect(readTypedTexts()).toHaveLength(1);
  await openDevice(db, "camille@example.test");
  await writeTypedTexts(db);
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
});

it("leaves nothing behind once signed out", async () => {
  keepTypedText(TODO, "title", "Relire le bail");
  await signOutDevice(db);
  expect(Object.keys(window.localStorage)).toEqual([]);
  // Typed meanwhile in another tab.
  keepTypedText(TODO, "title", "Relire le bail");
  await openDevice(db, "lou@example.test");
  expect(readTypedTexts()).toEqual([]);
});

it("goes on without the storage of the browser", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  keepTypedText(TODO, "title", "Relire le bail");
  await saveTypedText(db, id, "title", "Relire le bail");
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
});

it("leaves the text of another tab alone until it is closed", async () => {
  const closeTab = stubLocks().open("other");
  keepTypedText(TODO, "title", "Relire le b");
  moveToTab("other");
  const writing = writeTypedTexts(db);
  await writeTypedTexts(db);
  expect(readTypedTexts()).toMatchObject([{ text: "Relire le b" }]);
  expect(await db.mutations.count()).toBe(0);

  // Typed after this tab asked.
  clearTypedTexts();
  keepTypedText(TODO, "title", "Relire le bail");
  moveToTab("other");
  closeTab();
  await writing;
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
  expect(readTypedTexts()).toEqual([]);
});

it("does not erase the text of another tab by writing the same field", async () => {
  keepTypedText(TODO, "title", "Relire le bail");
  moveToTab("other");
  keepTypedText(TODO, "title", "Relire");
  await saveTypedText(db, id, "title", "Relire");
  expect(readTypedTexts()).toMatchObject([{ tab: "other" }]);
});

it("does not bring an older text back when the browser refuses the next one", async () => {
  keepTypedText(TODO, "title", "Relire");
  const refused = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
  keepTypedText(TODO, "title", "Relire le bail");
  await saveTypedText(db, id, "title", "Relire le bail");
  refused.mockRestore();
  await writeTypedTexts(db);
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");
});

it("does not bring an older text back over one saved meanwhile", async () => {
  keepTypedText(TODO, "title", "Relire");
  const writing = writeTypedTexts(db);
  keepTypedText(TODO, "title", "Relire le bail");
  await saveTypedText(db, id, "title", "Relire le bail");
  await writing;
  expect((await db.todos.get(id))?.title).toBe("Relire le bail");

  // Behind another text, which the database takes first.
  keepTypedText(TODO, "note", "Page 2");
  keepTypedText(TODO, "title", "Ancien");
  const both = writeTypedTexts(db);
  keepTypedText(TODO, "title", "Relire le bail signé");
  await saveTypedText(db, id, "title", "Relire le bail signé");
  await both;
  expect(await db.todos.get(id)).toMatchObject({
    title: "Relire le bail signé",
    note: "Page 2",
  });
  expect(readTypedTexts()).toEqual([]);
});

it("keeps the last gesture of the device over an older text", async () => {
  keepTypedText(TODO, "title", "Ancien texte");
  keepTypedText(TODO, "note", "Page 2");
  moveToTab("closed");
  const later = new Date(Date.now() + 1000);
  await updateTodo(db, id, { title: "Relire le bail" }, { now: later });
  await writeTypedTexts(db);
  expect(await db.todos.get(id)).toMatchObject({
    title: "Relire le bail",
    note: "Page 2",
  });
  expect(readTypedTexts()).toEqual([]);
  // Nothing of it stays in the database either.
  const keys = await db.meta.toCollection().primaryKeys();
  expect(keys.filter((key) => key.startsWith("written:"))).toEqual([]);
});

it("sends the version the text was typed on, not the one received since", async () => {
  keepTypedText({ id, serverVersion: 4 }, "title", "Relire le b");
  keepTypedText({ id, serverVersion: 9 }, "title", "Relire le bail");
  await db.todos.update(id, { serverVersion: 9, title: "Autre appareil" });
  await writeTypedTexts(db);
  expect(await db.mutations.toArray()).toMatchObject([
    { baseVersion: 4, fields: { title: "Relire le bail" } },
  ]);
});
