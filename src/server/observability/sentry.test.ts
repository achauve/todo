// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import * as Sentry from "@sentry/nextjs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

import { sendFailure, setFailureReporter } from "./failure-report";
import { startServerMonitoring } from "./sentry";

// `after` runs its tasks once the answer has left, or refuses outside a request.
const request = vi.hoisted(() => ({
  isOpen: true,
  tasks: [] as (() => Promise<void>)[],
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => {
    if (!request.isOpen) throw new Error("Called outside a request");
    request.tasks.push(task);
  },
}));

const EMAIL = "camille@example.test";

/** What reaches "Sentry": a listener on this machine. */
let received = "";
const listener = createServer((incoming, response) => {
  incoming.on("data", (chunk: Buffer) => (received += chunk.toString()));
  incoming.on("end", () => response.end("{}"));
});

beforeAll(async () => {
  await new Promise<void>((done) => listener.listen(0, "127.0.0.1", done));
  const { port } = listener.address() as AddressInfo;
  startServerMonitoring(`http://key@127.0.0.1:${port}/1`);
});

beforeEach(() => {
  received = "";
  request.isOpen = true;
  request.tasks = [];
});

afterAll(async () => {
  setFailureReporter();
  await Sentry.close(1000);
  listener.close();
});

/** As `pg` builds it: the value refused is everywhere in its texts. */
const databaseError = () =>
  Object.assign(new Error(`duplicate key (${EMAIL})\n    of a row`), {
    name: "error",
    code: "23505",
    detail: `Key (email)=(${EMAIL}) already exists.`,
    hint: `Not ${EMAIL}`,
    table: "todos",
  });

const send = () =>
  sendFailure({
    what: "Test: the request failed",
    error: databaseError(),
    route: "/api/sync/push",
    device: "3fa9c1d2",
  });

it("sends what the code knows of a failure, never what the error says", async () => {
  await send();
  for (const task of request.tasks) await task();
  for (const text of [
    "Test: the request failed",
    "/api/sync/push",
    "3fa9c1d2",
    "23505",
    "todos",
    "sentry.test.ts",
  ]) {
    expect(received).toContain(text);
  }
  for (const text of [EMAIL, "duplicate", "of a row", "server_name"]) {
    expect(received).not.toContain(text);
  }
});

it("waits for the answer to leave, and sends the same failure each time", async () => {
  await send();
  await send();
  expect(received).toBe("");
  for (const task of request.tasks) await task();
  expect(received.split('"exception"')).toHaveLength(3);
});

it("sends at once outside a request", async () => {
  request.isOpen = false;
  await send();
  expect(received).toContain("Test: the request failed");
});

it("removes the message of an error that came another way", async () => {
  Sentry.captureException(databaseError());
  await Sentry.flush(2000);
  expect(received).toContain('"exception"');
  expect(received).not.toContain(EMAIL);
});
