// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { noteCall, withCallLog } from "./call-log";
import { setTelemetry, type Telemetry } from "./telemetry";

const TRACE = "0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-1";

const request = (headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/sync/push?todo=abc", {
    method: "POST",
    headers: { cookie: "session=abc", ...headers },
    body: JSON.stringify({ title: "Rapport annuel" }),
  });

let written: Record<"info" | "warn" | "error", ReturnType<typeof vi.fn>>;

beforeEach(() => {
  const silent = (level: "info" | "warn" | "error") =>
    vi.spyOn(console, level).mockImplementation(() => {});
  written = {
    info: silent("info"),
    warn: silent("warn"),
    error: silent("error"),
  };
});

afterEach(() => {
  setTelemetry();
  vi.restoreAllMocks();
});

const answering = (status: number) =>
  withCallLog("/api/sync/push", async () => {
    noteCall({ device: "3fa9c1d2", received: 2, applied: 2 });
    return new Response("Rapport annuel", { status });
  });

it("writes one line for each call, made of its closed list of fields", async () => {
  await answering(200)(request());
  expect(written.info).toHaveBeenCalledOnce();
  expect(JSON.parse(written.info.mock.calls[0]![0])).toEqual({
    level: "info",
    route: "/api/sync/push",
    status: 200,
    ms: expect.any(Number),
    device: "3fa9c1d2",
    received: 2,
    applied: 2,
  });
});

it("has the level of the status", async () => {
  await answering(401)(request());
  expect(written.warn).toHaveBeenCalledOnce();
  await answering(503)(request());
  expect(written.error).toHaveBeenCalledOnce();
});

it("writes the line of a route that throws, and lets it throw", async () => {
  const failing = withCallLog("/api/sync/pull", async () => {
    throw new Error("Rapport annuel");
  });
  await expect(failing(request())).rejects.toThrow("Rapport annuel");
  expect(written.error).toHaveBeenCalledOnce();
  const line = written.error.mock.calls[0]![0];
  expect(line).toContain('"status":500');
  expect(line).not.toContain("Rapport");
});

it("keeps apart two calls at the same time", async () => {
  const secondEnded = Promise.withResolvers<void>();
  const route = withCallLog("/api/sync/push", async (call) => {
    const received = Number(call.headers.get("x-count"));
    await (received === 1 ? secondEnded.promise : null);
    noteCall({ received });
    return new Response();
  });
  const first = route(request({ "x-count": "1" }));
  await route(request({ "x-count": "2" }));
  secondEnded.resolve();
  await first;
  const counts = written.info.mock.calls.map(
    ([line]) => JSON.parse(line).received,
  );
  expect(counts).toEqual([2, 1]);
});

it("continues the trace of the device, and no other header", async () => {
  const span = vi.fn<Telemetry["span"]>((_start, run) => run());
  setTelemetry({ span, describe: () => {}, endCall: () => {} });
  await answering(200)(request({ "sentry-trace": TRACE }));
  await answering(200)(request({ "sentry-trace": "Rapport annuel" }));
  expect(span.mock.calls.map(([start]) => start)).toEqual([
    {
      name: "POST /api/sync/push",
      op: "http.server",
      from: { sentryTrace: TRACE, baggage: null },
    },
    { name: "POST /api/sync/push", op: "http.server", from: undefined },
  ]);
});

it("answers the same, once, when the telemetry fails", async () => {
  const fail = () => {
    throw new Error("Broken");
  };
  setTelemetry({ span: fail, describe: fail, endCall: fail });
  const handler = vi.fn(async () => new Response("done"));
  const answer = await withCallLog("/api/auth/verify", handler)(request());
  expect(await answer.text()).toBe("done");
  expect(handler).toHaveBeenCalledOnce();
});
