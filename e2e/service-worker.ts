import { expect, type Page } from "@playwright/test";

/**
 * Waits until the service worker of the page just opened has kept the whole
 * application: from then on, no page needs the network.
 *
 * WebKit can activate the worker between the request of a page and the
 * creation of its document: this page is then never controlled, and has to be
 * loaded again.
 *
 * `controller.state` is not what to wait for: a page loaded at the very moment
 * of the activation can miss its end on WebKit, and reads "activating" for as
 * long as it lives. A request says more: the browser holds those of a
 * controlled page until its worker is activated.
 */
export async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller))
    .not.toBeNull();
  await page.evaluate(async () => {
    await fetch(window.location.href);
  });
}
