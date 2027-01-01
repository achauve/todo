// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import * as Sentry from "@sentry/nextjs";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { inTransaction } from "@/db/bounded";

import { noteCall, withCallLog } from "./call-log";
import { sendFailure, setFailureReporter } from "./failure-report";
import { startServerMonitoring } from "./sentry";
import { setTelemetry } from "./telemetry";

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
  incoming.on("end", () => {
    received += "\n";
    response.end("{}");
  });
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
  setTelemetry();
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

describe("a call of a route", () => {
  const TITLE = "Rapport annuel";
  const TRACE_ID = "0af7651916cd43dd8448eb211c80319c";
  const SPAN_ID = "b7ad6b7169203331";

  const route = withCallLog("/api/sync/push", async (call) => {
    noteCall({ device: call.headers.get("x-device")!, received: 1 });
    const db = { query: async () => ({ rows: [], rowCount: 3 }) };
    await inTransaction(db as never, (bounded) =>
      bounded.query("update todos set title = $1", [TITLE]),
    );
    return new Response(TITLE);
  });
  const call = (device: string, trace?: string) =>
    route(
      new Request(`http://localhost:3000/api/sync/push?q=${TITLE}`, {
        method: "POST",
        headers: {
          cookie: "session=abc",
          "x-device": device,
          ...(trace !== undefined && {
            "sentry-trace": trace,
            baggage: `sentry-trace_id=${TRACE_ID},sentry-transaction=${EMAIL}`,
          }),
        },
        body: TITLE,
      }),
    );

  interface Trace {
    contexts: { trace: Record<string, unknown> };
    user: { id: string };
    spans: { op: string; description: string; data: object }[];
  }
  const traces = () =>
    received
      .split("\n")
      .filter((line) => line.includes('"type":"transaction","'))
      .map((line) => JSON.parse(line) as Trace);

  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  it("continues the trace of the device, down to its queries", async () => {
    await call("3fa9c1d2", `${TRACE_ID}-${SPAN_ID}-1`);
    for (const task of request.tasks) await task();
    const [trace] = traces();
    expect(trace).toMatchObject({
      transaction: "POST /api/sync/push",
      user: { id: "3fa9c1d2" },
      contexts: {
        trace: {
          trace_id: TRACE_ID,
          parent_span_id: SPAN_ID,
          op: "http.server",
          data: { received: 1, "http.response.status_code": 200 },
        },
      },
    });
    expect(trace!.spans.map(({ op }) => op)).toEqual(["db", "db", "db"]);
    expect(trace!.spans[1]).toMatchObject({
      description: "update todos set title = $1",
      data: { "db.response.returned_rows": 3 },
    });
    expect(received).toContain("/api/sync/push 200");
    for (const text of ["Rapport", "session=abc", EMAIL]) {
      expect(received).not.toContain(text);
    }
  });

  it("has a trace and a device of its own, two at a time", async () => {
    await Promise.all([call("3fa9c1d2"), call("0b1c2d3e")]);
    for (const task of request.tasks) await task();
    const sent = traces();
    expect(sent.map(({ user }) => user.id).sort()).toEqual([
      "0b1c2d3e",
      "3fa9c1d2",
    ]);
    const ids = sent.map(({ contexts }) => contexts.trace.trace_id);
    expect(new Set(ids).size).toBe(2);
    for (const { spans } of sent) expect(spans).toHaveLength(3);
  });
});
