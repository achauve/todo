import http from "node:http";

import { test, type Browser, type Page } from "@playwright/test";

import { SCREENS } from "../scripts/screens.mjs";

import { openSignedIn } from "./device";
import { waitForServiceWorker } from "./service-worker";

// Temporary: measures how often a cold opening gets no answer. Never merged.
const SECONDS = Number(process.env.HANG_SECONDS ?? 100);
const LIMIT = 6_000;
const PATHS = SCREENS.filter((screen) => screen !== "/connexion");

const WORKER = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => e.respondWith(new Response("<!doctype html><h1>sw</h1>", { headers: { "content-type": "text/html" } })));`;

/** "ok", or how it failed and after how long: an error is not a hang. */
async function opening(page: Page, url: string): Promise<string> {
  const start = Date.now();
  try {
    await page.goto(url, { timeout: LIMIT });
    return "ok";
  } catch (error) {
    const reason = String(error).includes("Timeout")
      ? "HUNG"
      : String(error).split("\n")[0]!.slice(0, 90);
    return `${reason} (${Date.now() - start} ms)`;
  }
}

async function measure(browser: Browser, mode: string, baseURL: string) {
  const end = Date.now() + SECONDS * 1000;
  let count = 0;
  let slowest = 0;
  const hangs: string[] = [];
  while (Date.now() < end) {
    const context = await browser.newContext({ baseURL });
    const first = await context.newPage();
    if (mode === "mini") {
      await first.goto("/");
      await first.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      });
      await first.reload();
      await first.evaluate(async () => {
        await fetch(window.location.href);
      });
    } else {
      await openSignedIn(first);
      await waitForServiceWorker(first);
    }
    if (mode !== "keep") await first.close();
    await context.setOffline(true);
    for (const [index, path] of PATHS.entries()) {
      const cold = await context.newPage();
      if (mode === "pause") await cold.waitForTimeout(1500);
      count++;
      const start = Date.now();
      const result = await opening(cold, path);
      if (result === "ok") {
        slowest = Math.max(slowest, Date.now() - start);
        if (mode !== "mini") {
          await cold
            .getByText(/^Hors ligne/)
            .filter({ visible: true })
            .first()
            .waitFor({ timeout: LIMIT });
        }
      } else {
        // Does it recover: alone, in another page, or opened again?
        const other = await context.newPage();
        const inAnother = await opening(other, path);
        await other.close();
        const alone = cold.url() !== "about:blank";
        const again = await opening(cold, path);
        await cold.close();
        const next = await context.newPage();
        const afterClosing = await opening(next, path);
        await next.close();
        hangs.push(
          `#${index} ${path} ${result} another=${inAnother} alone=${alone} again=${again} afterClosing=${afterClosing}`,
        );
        break;
      }
      await cold.close();
    }
    await context.close();
  }
  console.log(
    `\nHANG ${mode}: ${hangs.length} of ${count}, slowest other ${slowest} ms\n${hangs.map((line) => `HANG   ${mode} ${line}`).join("\n")}`,
  );
}

for (const [mode, lanes] of [
  ["close", 3],
  ["mini", 2],
  ["keep", 2],
  ["pause", 2],
] as const) {
  for (let lane = 0; lane < lanes; lane++) {
    test(`${mode} ${lane}`, async ({ browser, baseURL }) => {
      test.setTimeout((SECONDS + 90) * 1000);
      if (mode !== "mini") return measure(browser, mode, baseURL!);
      const server = http.createServer((request, response) => {
        const isWorker = request.url === "/sw.js";
        response.setHeader(
          "content-type",
          isWorker ? "text/javascript" : "text/html",
        );
        response.end(isWorker ? WORKER : "<!doctype html><h1>net</h1>");
      });
      await new Promise<void>((done) => server.listen(0, "localhost", done));
      const { port } = server.address() as { port: number };
      await measure(browser, mode, `http://localhost:${port}`);
      server.closeAllConnections();
      server.close();
    });
  }
}
