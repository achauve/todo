import { errors, test, type Page } from "@playwright/test";

/** An opening takes less than a second: after this long, its answer is lost. */
const LOST_MS = 8_000;

/**
 * Opens a screen from the service worker, without network; reloads the page
 * when no path is given.
 *
 * On Linux, WebKit now and then loses the answer of the service worker, and the
 * page waits for ever: about one opening in 130 with a worker of twenty lines,
 * none of them ours. Opening again is enough. So it is done once, on WebKit
 * only, and the CI says so: a screen that never opens still fails.
 */
export async function openOffline(page: Page, path?: string): Promise<void> {
  const open = (timeout?: number) =>
    path === undefined
      ? page.reload({ timeout })
      : page.goto(path, { timeout });
  if (page.context().browser()?.browserType().name() !== "webkit") {
    await open();
    return;
  }
  try {
    await open(LOST_MS);
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
    const text = `${path ?? page.url()} got no answer offline on WebKit, and was opened again`;
    test.info().annotations.push({ type: "opened again", description: text });
    // Shown with the run on GitHub.
    console.log(`\n::warning title=WebKit lost an answer::${text}`);
    await open();
  }
}
