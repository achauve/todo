import { expect, type Page } from "@playwright/test";

import type { DeviceState } from "../src/lib/local-db/device";

/**
 * Opens the application at `path` on a device signed in, without signing in:
 * the state is written in the local database as the sign-in page writes it.
 * There is no session: what the server says to this device is a refusal.
 */
export async function openSignedIn(page: Page, path = "/"): Promise<void> {
  // The sign-in page creates the local database.
  await page.goto("/connexion");
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
  const state: DeviceState = {
    lock: "open",
    email: "camille@example.test",
    signInId: "e2e",
  };
  await page.evaluate(async (value) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("todo");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction("meta", "readwrite");
    transaction.objectStore("meta").put({ key: "device", value });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, state);
  await page.goto(path);
}
