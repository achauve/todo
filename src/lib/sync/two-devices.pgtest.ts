/**
 * Two whole devices (local database, gestures, sync engine) and the real
 * routes on Postgres. Every rule has its own test in
 * src/server/sync/conflicts.pgtest.ts.
 */
import "fake-indexeddb/auto";

import type { Client } from "pg";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  readConflicts,
  sortConflict,
  undoChoice,
} from "@/lib/local-db/conflicts";
import { createLocalDb, type LocalDb } from "@/lib/local-db/db";
import {
  createProject,
  createTodo,
  deleteTodo,
  setTodoStatus,
  updateProject,
  updateTodo,
} from "@/lib/local-db/gestures";
import { openDevice } from "@/lib/local-db/device";
import { isListed } from "@/lib/local-db/reads";
import { saveTypedText, writeTypedTexts } from "@/lib/local-db/typed-texts";
import { endTyping, keepTypedText } from "@/lib/local-db/typed-texts-store";
import { newId } from "@/lib/model/ids";
import { placeOf } from "@/lib/model/place";
import { sessionHeaders, stubAccount } from "@/server/sync/http-testing";
import { handlePull, handlePush } from "@/server/sync/http";
import { openSyncDatabase } from "@/server/sync/testing";

import { createSyncEngine, type SyncEngine } from "./engine";
import { SYNC_PATHS } from "./protocol";

const PLACE = { space: "pro" } as const;

/** The storage of a page, its keys enumerable as in a browser. */
function memoryStorage() {
  const methods = {
    getItem(this: Record<string, string>, key: string) {
      return Object.hasOwn(this, key) ? this[key] : null;
    },
    setItem(this: Record<string, string>, key: string, value: string) {
      this[key] = value;
    },
    removeItem(this: Record<string, string>, key: string) {
      delete this[key];
    },
  };
  return Object.create(methods) as Storage;
}

let client: Client;
let close: () => Promise<void>;

interface Device {
  db: LocalDb;
  engine: SyncEngine;
  /** No request leaves. */
  isOffline: boolean;
  /** The server does the work, and the answer never comes back. */
  losesAnswers: boolean;
}

async function newDevice(): Promise<Device> {
  const db = createLocalDb(`device-${newId()}`);
  await openDevice(db, "camille@example.test");
  const headers = await sessionHeaders(client);
  const device: Device = {
    db,
    isOffline: false,
    losesAnswers: false,
    engine: createSyncEngine({
      db,
      fetch: async (path, init) => {
        if (device.isOffline) throw new TypeError("offline");
        const request = new Request(`http://localhost:3000${String(path)}`, {
          method: "POST",
          headers,
          body: init?.body,
        });
        const handle = path === SYNC_PATHS.push ? handlePush : handlePull;
        const response = await handle(request, client);
        if (device.losesAnswers) throw new TypeError("lost");
        return response;
      },
    }),
  };
  return device;
}

let phone: Device;
let mac: Device;

beforeAll(async () => {
  stubAccount();
  // What a page has and Node.js does not.
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  ({ client, close } = await openSyncDatabase());
});
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await close();
});
beforeEach(async () => {
  await client.query(
    "truncate todos, projects, sync_mutations, sync_writes cascade",
  );
  phone = await newDevice();
  mac = await newDevice();
});
afterEach(() => Promise.all([phone.db.delete(), mac.db.delete()]));

async function sync(...devices: Device[]): Promise<void> {
  for (const { engine } of devices) {
    await engine.sync();
    expect(engine.getState().status).toBe("synced");
  }
}

/** Both devices hold the same rows, and nothing waits. */
async function expectSame(): Promise<void> {
  await sync(phone, mac, phone);
  for (const table of ["todos", "projects"] as const) {
    expect(await mac.db.table(table).toArray()).toEqual(
      await phone.db.table(table).toArray(),
    );
  }
  expect(await phone.db.mutations.count()).toBe(0);
  expect(await mac.db.mutations.count()).toBe(0);
}

describe("two devices", () => {
  it("share what each one wrote offline", async () => {
    phone.isOffline = true;
    const projectId = await createProject(phone.db, {
      name: "Travaux",
      space: "perso",
    });
    const id = await createTodo(phone.db, {
      title: "Choisir le carrelage",
      place: { projectId },
      plannedOn: "2027-01-08",
    });
    await phone.engine.sync();
    expect(phone.engine.getState().status).toBe("offline");

    phone.isOffline = false;
    await sync(phone, mac);
    const todo = (await mac.db.todos.get(id))!;
    expect(todo).toMatchObject({ plannedOn: "2027-01-08" });
    const projects = await mac.db.projects.toArray();
    expect(placeOf(todo, new Map(projects.map((row) => [row.id, row])))) //
      .toMatchObject({ space: "perso", project: { name: "Travaux" } });
    await expectSame();
  });

  it("share a priority given offline, then taken away", async () => {
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    phone.isOffline = true;
    await updateTodo(phone.db, id, { priority: "P0" });
    phone.isOffline = false;
    await expectSame();
    expect(await mac.db.todos.get(id)).toMatchObject({ priority: "P0" });
    await updateTodo(mac.db, id, { priority: null });
    await expectSame();
    expect(await phone.db.todos.get(id)).toMatchObject({ priority: null });
  });

  it("keep both versions of a title, continued on each side", async () => {
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    await updateTodo(phone.db, id, { title: "Téléphone" });
    await updateTodo(mac.db, id, { title: "Mac" });
    await setTodoStatus(mac.db, id, "done");
    await updateTodo(mac.db, id, { title: "Mac, corrigé" });
    await expectSame();
    const todos = await mac.db.todos.toArray();
    expect(todos).toHaveLength(2);
    expect(await mac.db.todos.get(id)).toMatchObject({
      title: "Téléphone",
      status: "done",
      conflictKind: null,
    });
    expect(todos).toContainEqual(
      expect.objectContaining({
        title: "Mac, corrigé",
        status: "done",
        conflictKind: "edit",
        conflictOf: id,
      }),
    );
  });

  it("set aside what a closed page left, when the other one wrote since", async () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
      localStorage: memoryStorage(),
    });
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    keepTypedText((await mac.db.todos.get(id))!, "title", "Mac, page fermée");
    await updateTodo(phone.db, id, { title: "Téléphone" });
    // The version of the phone comes before the text is written.
    await sync(phone, mac);
    await writeTypedTexts(mac.db);
    await expectSame();
    expect(await mac.db.todos.toArray()).toHaveLength(2);
    expect((await mac.db.todos.get(id))?.title).toBe("Téléphone");
    const [conflict] = await readConflicts(phone.db);
    expect(conflict!.setAside[0]!.row).toMatchObject({
      title: "Mac, page fermée",
      conflictKind: "edit",
    });
  });

  it("make no conflict of a text left by a closed page when only this device wrote", async () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
      localStorage: memoryStorage(),
    });
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    const seen = (await mac.db.todos.get(id))!;
    const expectTitle = async (title: string) => {
      await expectSame();
      expect(await phone.db.todos.toArray()).toMatchObject([
        { title, conflictKind: null },
      ]);
    };

    // Nothing was written since.
    keepTypedText(seen, "title", "Deux");
    await writeTypedTexts(mac.db);
    await expectTitle("Deux");

    // Another tab wrote before the last key, and its version came back.
    await updateTodo(mac.db, id, { title: "Trois" }, { now: new Date(0) });
    await sync(mac);
    keepTypedText(seen, "title", "Quatre");
    await writeTypedTexts(mac.db);
    await expectTitle("Quatre");

    // And after it: the last gesture stays.
    keepTypedText(seen, "title", "Cinq");
    const later = new Date(Date.now() + 1000);
    await updateTodo(mac.db, id, { title: "Six" }, { now: later });
    await sync(mac);
    await writeTypedTexts(mac.db);
    await expectTitle("Six");
  });

  it("make one conflict of a text still being typed when the other one wrote", async () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
      localStorage: memoryStorage(),
    });
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    /** A pause in the typing, long enough for the text to be sent. */
    const type = async (title: string) => {
      keepTypedText((await mac.db.todos.get(id))!, "title", title);
      await saveTypedText(mac.db, id, "title", title);
      await sync(mac);
    };
    await type("Mac");
    await sync(phone);
    await updateTodo(phone.db, id, { title: "Téléphone" });
    // Received on the Mac, under what is being typed.
    await sync(phone, mac);
    await type("Mac, suite");
    await type("Mac, suite et fin");
    await expectSame();
    expect((await mac.db.todos.get(id))?.title).toBe("Téléphone");
    const conflicts = await readConflicts(phone.db);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.setAside.map(({ row }) => row)).toMatchObject([
      { title: "Mac, suite et fin" },
    ]);

    // The field is left, and shows the title of the phone: now it is known.
    endTyping(id, "title");
    await type("Téléphone, relu");
    await expectSame();
    expect((await phone.db.todos.get(id))?.title).toBe("Téléphone, relu");
    expect(await phone.db.todos.count()).toBe(2);
  });

  it("leave a todo deleted when a closed page left a text for it", async () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
      localStorage: memoryStorage(),
    });
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    keepTypedText((await mac.db.todos.get(id))!, "title", "Mac, page fermée");
    await deleteTodo(phone.db, id);
    await sync(phone, mac);
    await writeTypedTexts(mac.db);
    await expectSame();
    expect(await mac.db.todos.toArray()).toMatchObject([{ title: "Un" }]);
    expect((await mac.db.todos.get(id))?.deletedAt).not.toBeNull();
  });

  it("sort out a conflict on one of them, and it leaves both", async () => {
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    await updateTodo(phone.db, id, { title: "Téléphone" });
    await updateTodo(mac.db, id, { title: "Mac" });
    await expectSame();
    const [conflict] = await readConflicts(phone.db);
    expect(await readConflicts(mac.db)).toEqual([conflict]);
    const copyId = conflict!.setAside[0]!.row.id;

    // Kept as two todos, then undone: the conflict is back on both.
    const undoing = await sortConflict(phone.db, conflict!, "all");
    await expectSame();
    expect(await readConflicts(mac.db)).toEqual([]);
    await undoChoice(phone.db, undoing);
    await expectSame();
    expect(await readConflicts(mac.db)).toHaveLength(1);

    await sortConflict(phone.db, conflict!, { keepId: copyId });
    await expectSame();
    for (const { db } of [phone, mac]) {
      expect(await readConflicts(db)).toEqual([]);
      const left = (await db.todos.toArray()).filter(isListed);
      expect(left).toMatchObject([{ id, title: "Mac" }]);
    }
  });

  it("send a change once when the answer was lost", async () => {
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    await updateTodo(phone.db, id, { title: "Téléphone" });
    await sync(phone);
    await updateTodo(mac.db, id, { title: "Mac" });
    mac.losesAnswers = true;
    await mac.engine.sync();
    expect(mac.engine.getState().status).toBe("offline");
    await updateTodo(mac.db, id, { title: "Mac, corrigé" });
    mac.losesAnswers = false;
    await expectSame();
    const titles = (await phone.db.todos.toArray()).map(({ title }) => title);
    expect(titles.sort()).toEqual(["Mac, corrigé", "Téléphone"]);
  });

  it("keep a todo changed here and deleted there", async () => {
    const id = await createTodo(phone.db, { title: "Un", place: PLACE });
    await sync(phone, mac);
    await deleteTodo(phone.db, id);
    await updateTodo(mac.db, id, { note: "Important" });
    await expectSame();
    expect(await phone.db.todos.get(id)).toMatchObject({
      note: "Important",
      deletedAt: null,
      conflictKind: "delete",
    });
  });

  it("keep a text cut in the middle of an emoji", async () => {
    const id = await createTodo(phone.db, {
      title: "Appeler Paul \ud83d",
      place: PLACE,
      note: "Son numéro \ud83d",
    });
    await phone.engine.sync();
    await updateTodo(phone.db, id, { note: "Un autre numéro \ud83d" });
    await phone.engine.sync();
    await mac.engine.sync();
    for (const { db } of [phone, mac]) {
      expect(await db.todos.get(id)).toMatchObject({
        title: "Appeler Paul \ufffd",
        note: "Un autre numéro \ufffd",
      });
    }
  });

  it("move the todos of a project with it", async () => {
    const projectId = await createProject(phone.db, {
      name: "Travaux",
      space: "perso",
    });
    await sync(phone, mac);
    await updateProject(phone.db, projectId, { space: "pro" });
    const place = { projectId };
    const id = await createTodo(mac.db, { title: "Un", place });
    await expectSame();
    expect(await mac.db.projects.get(projectId)).toMatchObject({
      space: "pro",
    });
    expect(await phone.db.todos.get(id)).toMatchObject({ projectId });
  });

  it("exchange more rows than one request holds", async () => {
    const titles = Array.from({ length: 620 }, (_, index) => `Todo ${index}`);
    for (const title of titles) {
      await createTodo(phone.db, { title, place: PLACE });
    }
    await sync(phone, mac);
    expect(await mac.db.todos.count()).toBe(titles.length);
  }, 30_000);
});
