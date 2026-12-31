import type { Page } from "@playwright/test";

import type { Project, Todo } from "../src/lib/model/schema";

import { openSignedIn } from "./device";

/** Opens `path` on a signed-in device that already holds these rows. */
export async function openWith(
  page: Page,
  rows: { projects?: Project[]; todos: Todo[] },
  path = "/",
): Promise<void> {
  await openSignedIn(page, path);
  await page.evaluate(async (stores) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("todo");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction(Object.keys(stores), "readwrite");
    for (const [name, values] of Object.entries(stores)) {
      for (const value of values) transaction.objectStore(name).put(value);
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, rows);
  await page.reload();
}
