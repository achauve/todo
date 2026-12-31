/**
 * What a test about a new version of the application imports: an address of
 * its own, where a second version can be put online during the test.
 *
 * The build of the tests makes one version. A small server, started by the
 * test, passes every request on to it. Once `release()` is called, it serves
 * what a deployment changes for a device: another `sw.js`, whose documents
 * have another revision, and these documents, marked as the second version.
 *
 * It answers over the network, as a deployment does: Playwright cannot answer
 * the requests of a service worker itself on WebKit.
 */
import {
  createServer,
  request as httpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
} from "node:http";
import type { AddressInfo } from "node:net";
import { buffer, text } from "node:stream/consumers";

import { test as base, type Page } from "@playwright/test";

const VERSION = "e2e-version";

/** Set by the server on a document of the second version only. */
export const secondVersion = (page: Page) =>
  page.locator(`meta[name="${VERSION}"]`);

/**
 * Left out both ways: they belong to one connection, let the application
 * answer « 304 », or say the length of a body that may change here.
 */
const LEFT_OUT = [
  "accept-encoding",
  "connection",
  "content-length",
  "etag",
  "host",
  "if-modified-since",
  "if-none-match",
  "keep-alive",
  "transfer-encoding",
];

const headersOf = (message: IncomingMessage): IncomingHttpHeaders =>
  Object.fromEntries(
    Object.entries(message.headers).filter(
      ([name]) => !LEFT_OUT.includes(name),
    ),
  );

/** Always to the application, whatever address the request asks for. */
function passOn(request: IncomingMessage, application: URL) {
  return new Promise<IncomingMessage>((resolve, reject) => {
    const passed = httpRequest(
      {
        host: application.hostname,
        port: application.port,
        path: request.url,
        method: request.method,
        // The application takes a `POST` from its own pages only: it is told
        // the address they are served from, as a host does.
        headers: {
          ...headersOf(request),
          "x-forwarded-host": request.headers.host,
        },
      },
      resolve,
    );
    passed.on("error", reject);
    request.pipe(passed);
  });
}

/** What the second version changes in a file of the first one. */
function change(content: string, isWorker: boolean): string {
  if (isWorker) {
    const changed = content.replace(/(revision:"[0-9a-f]{64})"/g, '$1-2"');
    if (changed === content) throw new Error("No revision found in sw.js");
    return changed;
  }
  return content.replace(
    "<head>",
    `<head><meta name="${VERSION}" content="2"/>`,
  );
}

async function startServer(application: URL) {
  let isReleased = false;
  const server = createServer((request, response) => {
    // A path only: a full address would name a server of its own.
    if (!request.url?.startsWith("/")) {
      response.writeHead(400).end();
      return;
    }
    const answer = async () => {
      const source = await passOn(request, application);
      const isWorker = request.url === "/sw.js";
      const isDocument =
        source.headers["content-type"]?.startsWith("text/html") ?? false;
      const body =
        isReleased && (isWorker || isDocument)
          ? change(await text(source), isWorker)
          : await buffer(source);
      response.writeHead(source.statusCode!, headersOf(source)).end(body);
    };
    // Seen by the page as a network failure, and said in the report.
    answer().catch((error: unknown) => {
      console.error("[next-version] %s:", request.url, error);
      response.destroy();
    });
  });
  // This machine only, on a port that the system picks among the free ones.
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    release: () => {
      isReleased = true;
    },
    stop: async () => {
      const closed = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections();
      await closed;
    },
  };
}

type Deployment = Awaited<ReturnType<typeof startServer>>;

export const test = base.extend<{ deployment: Deployment }>({
  deployment: async ({}, provide, testInfo) => {
    const deployment = await startServer(
      new URL(testInfo.project.use.baseURL!),
    );
    try {
      await provide(deployment);
    } finally {
      await deployment.stop();
    }
  },
  baseURL: async ({ deployment }, provide) => {
    await provide(deployment.origin);
  },
});
