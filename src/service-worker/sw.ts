/// <reference lib="esnext" />
/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

import type { ScreenPayloads } from "../../scripts/build-output.mjs";

// Both are replaced at build time (see scripts/build-service-worker.mjs): the
// list of files to precache, and the navigation payloads of the screens.
declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
    __SCREEN_PAYLOADS: ScreenPayloads;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Temporary: what the worker did, asked for after a hang. Never merged.
const diary: string[] = [`born ${Date.now()}`];
const note = (line: string) => {
  if (diary.length > 4000) diary.splice(1, 2000);
  diary.push(`${Date.now()} ${line}`);
};
self.addEventListener("fetch", (event) => {
  const name = `${event.request.mode} ${new URL(event.request.url).pathname}`;
  note(`event ${name}`);
  const respondWith = event.respondWith.bind(event);
  event.respondWith = (given) => {
    const isBuffered =
      (self as unknown as { BUFFERED?: boolean }).BUFFERED === true &&
      event.request.mode === "navigate";
    const answer = !isBuffered
      ? given
      : Promise.resolve(given).then(async (response) => {
          const body = await response.arrayBuffer();
          const { status, statusText, headers } = response;
          return new Response(body, { status, statusText, headers });
        });
    Promise.resolve(answer).then(
      (response) => note(`answer ${response.status} ${name}`),
      (error: unknown) => note(`refused ${String(error)} ${name}`),
    );
    respondWith(answer);
  };
});
const cacheMatch = Cache.prototype.match;
Cache.prototype.match = async function (request, options) {
  const url =
    typeof request === "string"
      ? request
      : "url" in request
        ? request.url
        : String(request);
  const name = new URL(url, self.location.href).pathname;
  note(`match< ${name}`);
  const found = await cacheMatch.call(this, request, options);
  note(`match> ${found === undefined ? "nothing" : "found"} ${name}`);
  return found;
};
const storageMatch = CacheStorage.prototype.match;
CacheStorage.prototype.match = async function (request, options) {
  note("storage<");
  const found = await storageMatch.call(this, request, options);
  note(`storage> ${found === undefined ? "nothing" : "found"}`);
  return found;
};
self.addEventListener("message", (event) => {
  if (event.data === "diary") event.ports[0]?.postMessage(diary);
});

/**
 * What the router asks for to move to a screen, answered from this script and
 * never from the network. A request that fails sends the router
 * to the precached document, but one that gets no answer, as on a weak
 * connection, would keep the screen waiting for as long. The
 * payloads come with the script: they are there as soon as the version is, and
 * they are never those of another one.
 *
 * The router says where it comes from in the address and the headers of the
 * request. The answer does not depend on it: a screen is one static document,
 * asked for whole or by segment.
 */
const { screens: screenPayloads, deploymentId } = self.__SCREEN_PAYLOADS;

function answerWithPayload(request: Request): Response {
  const screen = screenPayloads[new URL(request.url).pathname];
  const segment = request.headers.get("Next-Router-Segment-Prefetch");
  const payload =
    segment === null ? screen?.navigation : screen?.segments[segment];
  // As without network: the router loads the document instead.
  if (payload === undefined) return Response.error();
  const headers = new Headers({ "Content-Type": "text/x-component" });
  // The headers the router reads, as the server sends them: a static segment,
  // or how long the payload of a screen can be kept.
  if (segment !== null) headers.set("X-Nextjs-Postponed", "2");
  else if (screen.staleTime) {
    headers.set("X-Nextjs-Stale-Time", screen.staleTime);
  }
  // With a deployment identifier, the payload does not name its version: the
  // router compares this header with the page.
  if (deploymentId) headers.set("X-Nextjs-Deployment-Id", deploymentId);
  return new Response(payload, { headers });
}

const serwist = new Serwist({
  // Installed with the worker and served cache-first: the documents of the
  // screens, the JavaScript and CSS of the build, fonts and icons. This
  // is what lets the app start without network.
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    // When the host gives the build a deployment identifier (Vercel's Skew
    // Protection does), Next.js asks for its assets as
    // `/_next/static/...?dpl=<id>`. The files are precached without that
    // parameter: ignore it, or the precache would never be found and the app
    // would depend on the browser's HTTP cache to start offline. Serwist's own
    // defaults are kept.
    // `id` tells a screen what to show, such as one project: it is read in the
    // page, whose document is the same.
    ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^dpl$/, /^id$/],
  },
  // A new version waits until the user accepts it (or until the app is fully
  // closed): activating it under a running page would mix two builds.
  // The page asks for it with a `SKIP_WAITING` message, which Serwist handles.
  skipWaiting: false,
  // Take control of the page that installed the worker, so that the very
  // first visit is enough to work offline.
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin &&
        request.headers.get("RSC") === "1" &&
        Object.hasOwn(screenPayloads, url.pathname),
      handler: ({ request }) => Promise.resolve(answerWithPayload(request)),
    },
  ],
  // Everything else goes to the network untouched. In particular, no API
  // response is ever served from a cache.
});

serwist.addEventListeners();
