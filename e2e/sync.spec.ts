import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

import { sampleTodo } from "../src/lib/model/samples";
import { TABLES } from "../src/lib/model/tables";

import { signIn, test } from "./auth";

/** Runs a request on a store of the local database, as the page holds it. */
function onStore(
  page: Page,
  store: string,
  method: "put" | "add" | "get" | "getAll",
  value?: unknown,
): Promise<unknown> {
  return page.evaluate(
    async ([name, action, argument]) => {
      const settled = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const db = await settled(indexedDB.open("todo"));
      try {
        const target = db.transaction(name, "readwrite").objectStore(name);
        return await settled(
          target[action](argument as never) as IDBRequest<unknown>,
        );
      } finally {
        db.close();
      }
    },
    [store, method, value] as const,
  );
}

interface Row {
  id: string;
  title: string;
  serverVersion: number | null;
  conflictOf: string | null;
}

async function todos(page: Page, ids: string[]): Promise<Row[]> {
  const rows = (await onStore(page, "todos", "getAll")) as Row[];
  return rows.filter(
    ({ id, conflictOf }) => ids.includes(id) || ids.includes(conflictOf ?? ""),
  );
}

/** What `write` stores. There is no screen to type a todo in yet (#16). */
async function queue(
  page: Page,
  row: Row,
  type: "create" | "update",
  fields: object,
): Promise<void> {
  await onStore(page, "todos", "put", { ...row, ...fields });
  await onStore(page, "mutations", "add", {
    id: randomUUID(),
    gestureId: randomUUID(),
    table: "todos",
    rowId: row.id,
    type,
    fields,
    baseVersion: row.serverVersion ?? 0,
    knownVersion: row.serverVersion ?? 0,
    actedAt: new Date().toISOString(),
  });
}

const titles = async (page: Page, id: string) =>
  (await todos(page, [id])).map(({ title }) => title).sort();

test("two devices keep both versions of what each changed offline", async ({
  page: phone,
  browser,
  database,
}) => {
  await signIn(phone, database);
  const other = await browser.newContext();
  const now = new Date().toISOString();
  const todo = sampleTodo({ title: "Un", statusAt: now, notedAt: now });
  try {
    const mac = await other.newPage();
    await signIn(mac, database);

    await phone.context().setOffline(true);
    const fields = Object.fromEntries(
      Object.keys(TABLES.todos.columns).map((name) => [
        name,
        todo[name as keyof typeof todo],
      ]),
    );
    await queue(phone, todo, "create", fields);
    // Back on the network: the queue leaves without anything else.
    await phone.context().setOffline(false);
    await expect
      .poll(async () => (await todos(phone, [todo.id]))[0]?.serverVersion)
      .toBeGreaterThan(0);
    await mac.reload();
    await expect.poll(() => titles(mac, todo.id)).toEqual(["Un"]);

    await phone.context().setOffline(true);
    await other.setOffline(true);
    const [onPhone] = await todos(phone, [todo.id]);
    const [onMac] = await todos(mac, [todo.id]);
    await queue(phone, onPhone!, "update", { title: "Téléphone" });
    await queue(mac, onMac!, "update", { title: "Mac" });
    await phone.context().setOffline(false);
    await expect.poll(() => onStore(phone, "mutations", "getAll")).toEqual([]);
    await other.setOffline(false);
    const both = ["Mac", "Téléphone"];
    await expect.poll(() => titles(mac, todo.id)).toEqual(both);
    await phone.reload();
    await expect.poll(() => titles(phone, todo.id)).toEqual(both);
    expect(
      (await todos(phone, [todo.id])).map((row) => row.conflictOf),
    ).toEqual(expect.arrayContaining([null, todo.id]));
  } finally {
    await other.close();
    // The other tests sign in to the same account: the banner of this conflict
    // would move their screen during a click.
    await database.query(
      "update todos set deleted_at = now() where id = $1 or conflict_of = $1",
      [todo.id],
    );
  }
});
