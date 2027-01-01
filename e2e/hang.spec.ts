import http from "node:http";

import {
  devices,
  test,
  webkit,
  type Browser,
  type Page,
} from "@playwright/test";

import { SCREENS } from "../scripts/screens.mjs";

import { openSignedIn } from "./device";
import { waitForServiceWorker } from "./service-worker";

// Temporary: measures how often a cold opening gets no answer. Never merged.
const SECONDS = Number(process.env.HANG_SECONDS ?? 100);
const LIMIT = 6_000;
const FIRST_LIMIT = Number(process.env.HANG_LIMIT ?? LIMIT);
const PATHS = SCREENS.filter((screen) => screen !== "/connexion");

/** The pages of the application, with a worker of twenty lines: no Serwist. */
const plainWorker = (files: string[]) => `
const diary = ["born " + Date.now()];
const note = (line) => diary.push(Date.now() + " " + line);
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open("v1").then((c) => c.addAll(${JSON.stringify(files)}))); });
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  const path = new URL(e.request.url).pathname;
  const name = e.request.mode + " " + path;
  note("event " + name);
  if (e.request.headers.get("RSC")) return e.respondWith(new Response("", { status: 404 }));
  e.respondWith(caches.match(path).then((found) => {
    note("answer " + (found ? found.status : "network") + " " + name);
    return found ?? fetch(e.request);
  }));
});
self.addEventListener("message", (e) => { if (e.data === "diary") e.ports[0].postMessage(diary); });`;

/** The application, on a port of its own, with the worker of this mode. */
async function serve(mode: string, target: string): Promise<http.Server> {
  const own = await (await fetch(`${target}/sw.js`)).text();
  const files = [...own.matchAll(/"?url"?:"([^"]+)"/g)].map(([, url]) => url!);
  const worker =
    mode === "plain"
      ? plainWorker([...new Set(files)])
      : mode === "buffer"
        ? `self.BUFFERED = true;${own}`
        : own;
  const server = http.createServer((request, response) => {
    if (request.url === "/sw.js") {
      response.setHeader("content-type", "text/javascript");
      response.end(worker);
      return;
    }
    const { method, headers, url } = request;
    const forwarded = http.request(target + url, { method, headers }, (got) => {
      response.writeHead(got.statusCode!, got.headers);
      got.pipe(response);
    });
    forwarded.on("error", () => response.destroy());
    request.pipe(forwarded);
  });
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  return server;
}

/** What the worker wrote since `start`, asked from a page it controls. */
const readDiary = (page: Page, start: number) =>
  page
    .evaluate(
      (from) =>
        new Promise<string[]>((resolve) => {
          const { port1, port2 } = new MessageChannel();
          setTimeout(() => resolve(["no diary"]), 3000);
          port1.onmessage = ({ data }: MessageEvent<string[]>) =>
            resolve([
              data[0]!,
              ...data
                .slice(1)
                .filter((line) => {
                  const at = Number(line.split(" ")[0]);
                  return at > from - 400 && at < from + 6000;
                })
                .map((line) => {
                  const [at, ...rest] = line.split(" ");
                  return `${Number(at) - from} ${rest.join(" ")}`;
                }),
            ]);
          navigator.serviceWorker.controller?.postMessage("diary", [port2]);
        }),
      start,
    )
    .catch((error: unknown) => [String(error)]);

/** "ok", or how it failed and after how long: an error is not a hang. */
async function opening(
  page: Page,
  url: string,
  timeout = LIMIT,
): Promise<string> {
  const start = Date.now();
  try {
    await page.goto(url, { timeout });
    return "ok";
  } catch (error) {
    const reason = String(error).includes("Timeout")
      ? "HUNG"
      : String(error).split("\n")[0]!.slice(0, 90);
    return `${reason} (${Date.now() - start} ms)`;
  }
}

async function measure(given: Browser, mode: string, baseURL: string) {
  let browser = given;
  let crashes = 0;
  const end = Date.now() + SECONDS * 1000;
  let count = 0;
  let slowest = 0;
  const hangs: string[] = [];
  while (Date.now() < end) {
    try {
      const context = await browser.newContext({
        ...devices["iPhone 15"],
        baseURL,
      });
      const first = await context.newPage();
      await openSignedIn(first);
      await waitForServiceWorker(first);
      if (mode !== "keep") await first.close();
      await context.setOffline(true);
      for (const [index, path] of PATHS.entries()) {
        const cold = await context.newPage();
        if (mode === "pause") await cold.waitForTimeout(1500);
        count++;
        const start = Date.now();
        const result = await opening(cold, path, FIRST_LIMIT);
        if (result === "ok") {
          slowest = Math.max(slowest, Date.now() - start);
          await cold
            .getByText(/^Hors ligne/)
            .filter({ visible: true })
            .first()
            .waitFor({ timeout: LIMIT });
        } else {
          // Does it recover: alone, in another page, or opened again?
          const other = await context.newPage();
          const inAnother = await opening(other, path);
          const diary = await readDiary(other, start);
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
          console.log(
            `\nDIARY ${mode} ${path} start=${start}\n${diary.map((line) => `DIARY   ${line}`).join("\n")}`,
          );
          break;
        }
        await cold.close();
      }
      await context.close();
    } catch (error) {
      crashes++;
      console.log(`\nCRASH ${mode} ${String(error).split("\n")[0]}`);
      await browser.close().catch(() => {});
      browser = await webkit.launch();
    }
  }
  if (browser !== given) await browser.close();
  console.log(
    `\nHANG ${mode}: ${hangs.length} of ${count}, slowest other ${slowest} ms, ${crashes} crashes\n${hangs.map((line) => `HANG   ${mode} ${line}`).join("\n")}`,
  );
}

for (const [mode, lanes] of [
  ["close", 2],
  ["buffer", 7],
] as const) {
  for (let lane = 0; lane < lanes; lane++) {
    test(`${mode} ${lane}`, async ({ browser, baseURL }) => {
      test.setTimeout((SECONDS + 90) * 1000);
      const server = await serve(mode, baseURL!);
      const { port } = server.address() as { port: number };
      await measure(browser, mode, `http://localhost:${port}`);
      server.closeAllConnections();
      server.close();
    });
  }
}
