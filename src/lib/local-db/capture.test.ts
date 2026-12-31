import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { newId } from "@/lib/model/ids";

import { addCaptured, undoCaptured, writeWaiting } from "./capture";
import {
  clearCapture,
  readCapture,
  updateCapture,
  type CaptureDraft,
} from "./capture-store";
import { createLocalDb, type LocalDb } from "./db";
import {
  applyRefusal,
  openDevice,
  readDeviceState,
  signOutDevice,
} from "./device";

const typed = (title: string): CaptureDraft => ({
  title,
  ignored: [],
  dueOn: null,
  space: null,
  projectId: null,
});
const DRAFT = typed("Appeler Paul demain");
const captured = (title = "Appeler Paul") => ({
  todo: {
    title,
    place: { space: "perso" },
    plannedOn: "2027-01-15",
  } as const,
  space: "perso" as const,
  draft: DRAFT,
});

let db: LocalDb;
beforeEach(async () => {
  clearCapture();
  db = createLocalDb(`capture-${newId()}`);
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
});

/** The page closes before the database has answered. */
function addThenClose(title?: string): string {
  const closed = createLocalDb(`closed-${newId()}`);
  vi.spyOn(closed, "transaction").mockReturnValue(
    new Promise(() => {}) as never,
  );
  return addCaptured(closed, captured(title)).id;
}

it("adds the todo in place of its draft", async () => {
  updateCapture({ draft: DRAFT });
  const { id, done } = addCaptured(db, captured());
  expect(readCapture()).toMatchObject({ draft: null, waiting: [{ id }] });
  expect(await done).toBe(true);
  expect(await db.todos.get(id)).toMatchObject({
    title: "Appeler Paul",
    space: "perso",
    plannedOn: "2027-01-15",
  });
  expect(await db.mutations.count()).toBe(1);
  expect(readCapture()).toEqual({
    draft: null,
    lastSpace: "perso",
    waiting: [],
  });
});

it("writes later, once, what a closed page left, at the time it was added", async () => {
  const id = addThenClose();
  const { at } = readCapture().waiting[0]!;
  await Promise.all([writeWaiting(db), writeWaiting(db)]);
  expect(await db.todos.toArray()).toMatchObject([{ id, notedAt: at }]);
  expect(await db.mutations.count()).toBe(1);
  expect(readCapture().waiting).toEqual([]);
});

it("does not write again what was written before the page closed", async () => {
  addThenClose();
  const { waiting } = readCapture();
  await writeWaiting(db);
  updateCapture({ waiting });
  await writeWaiting(db);
  expect(await db.todos.count()).toBe(1);
  expect(readCapture().waiting).toEqual([]);
});

it("puts the text back when the database refuses it", async () => {
  const { done } = addCaptured(db, captured("x".repeat(301)));
  updateCapture({ draft: typed("Autre") });
  expect(await done).toBe(false);
  expect(await db.todos.count()).toBe(0);
  expect(readCapture()).toMatchObject({
    draft: { title: "Appeler Paul demain Autre" },
    waiting: [],
  });
});

it("takes an addition back, and its draft unless another one is typed", async () => {
  const first = addCaptured(db, captured());
  await first.done;
  await undoCaptured(db, first.id, DRAFT);
  expect((await db.todos.get(first.id))?.deletedAt).not.toBeNull();
  expect(readCapture().draft).toEqual(DRAFT);

  const second = addCaptured(db, captured());
  await second.done;
  updateCapture({ draft: typed("Autre") });
  await undoCaptured(db, second.id, DRAFT);
  expect(readCapture().draft?.title).toBe("Autre");
});

it("waits for the next sign-in after a refused session", async () => {
  const device = await readDeviceState(db);
  if (device.lock !== "open") throw new Error("The device must be open");
  await applyRefusal(db, device.signInId, { wipe: false });
  const { done } = addCaptured(db, captured());
  expect(await done).toBe(false);
  await openDevice(db, "camille@example.test");
  await writeWaiting(db);
  expect(await db.todos.count()).toBe(1);
});

it("leaves nothing behind once signed out", async () => {
  updateCapture({ draft: DRAFT });
  addThenClose();
  await signOutDevice(db);
  expect(window.localStorage.getItem("todo.capture")).toBeNull();
  // Typed meanwhile in another tab.
  updateCapture({ draft: DRAFT });
  await openDevice(db, "lou@example.test");
  expect(readCapture()).toEqual({ draft: null, lastSpace: null, waiting: [] });
});

it("goes on without the storage of the browser, and says so", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  expect(updateCapture({ draft: DRAFT })).toBe(false);
  expect(readCapture().draft).toEqual(DRAFT);
});
