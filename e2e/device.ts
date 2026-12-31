import { expect, type Page } from "@playwright/test";

import type { DeviceState } from "../src/lib/local-db/device";

/**
 * Opens the application at `path` on a device signed in, without signing in:
 * the state is written in the local database as the sign-in page writes it.
 * There is no session, and a refusal would lock the device: no page of this
 * browser reaches the server, which leaves the device as offline. The page
 * itself cuts its calls: once a service worker runs it, `page.route` no longer
 * sees them all.
 */
export async function openSignedIn(page: Page, path = "/"): Promise<void> {
  await page.context().addInitScript(() => {
    const send = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      return new URL(url, location.href).pathname.startsWith("/api/")
        ? Promise.reject(new TypeError("Failed to fetch"))
        : send(input, init);
    };
  });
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
