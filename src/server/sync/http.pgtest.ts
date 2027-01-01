import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { newId } from "@/lib/model/ids";
import { sampleTodo } from "@/lib/model/samples";
import {
  PUSH_BATCH_SIZE,
  MIN_CLIENT_SCHEMA_VERSION,
  SYNC_SCHEMA_VERSION,
  countRows,
  pullResponseSchema,
  pushResponseSchema,
} from "@/lib/sync/protocol";

import { withCallLog } from "@/server/observability/call-log";

import { MAX_BODY_BYTES, handlePull, handlePush } from "./http";
import { sessionHeaders, stubAccount } from "./http-testing";
import { openSyncDatabase } from "./testing";

let client: Client;
let close: () => Promise<void>;
let headers: Record<string, string>;

beforeAll(async () => {
  stubAccount();
  ({ client, close } = await openSyncDatabase());
  headers = await sessionHeaders(client);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await close();
});

const request = (body: unknown, changes: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/sync", {
    method: "POST",
    headers: { ...headers, ...changes },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const emptyPush = {
  schemaVersion: SYNC_SCHEMA_VERSION,
  deviceId: newId(),
  mutations: [],
};
const firstPull = { schemaVersion: SYNC_SCHEMA_VERSION, cursor: 0 };

describe("the sync routes", () => {
  it("push, then pull what was pushed", async () => {
    const todo = sampleTodo();
    const { title, note, space, projectId, plannedOn, dueOn } = todo;
    const { priority, status, statusAt, notedAt } = todo;
    const pushed = await handlePush(
      request({
        ...emptyPush,
        mutations: [
          {
            id: newId(),
            table: "todos",
            rowId: todo.id,
            type: "create",
            fields: {
              ...{ title, note, space, projectId, plannedOn, dueOn },
              ...{ priority, status, statusAt, notedAt },
            },
            baseVersion: 0,
            knownVersion: 0,
            actedAt: statusAt,
          },
        ],
      }),
      client,
    );
    expect(pushed.status).toBe(200);
    expect(pushed.headers.get("set-cookie")).toContain("todo_session=");
    const { results } = pushResponseSchema.parse(await pushed.json());
    expect(results).toMatchObject([{ status: "applied" }]);

    const pulled = await handlePull(request(firstPull), client);
    const { rows } = pullResponseSchema.parse(await pulled.json());
    expect(rows.todos).toMatchObject([{ id: todo.id, title }]);
  });

  it.each([
    ["push", handlePush, emptyPush],
    ["pull", handlePull, firstPull],
  ] as const)("%s only for a session", async (_, handle, body) => {
    const response = await handle(request(body, { cookie: "" }), client);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthenticated" });
  });

  it.each([
    ["a page of another site", emptyPush, 403, { origin: "https://a.test" }],
    ["a form", emptyPush, 415, { "content-type": "text/plain" }],
    ["what is not JSON", "{", 400, {}],
    ["a push without a device", { ...emptyPush, deviceId: "42" }, 400, {}],
    [
      "an older application",
      { ...emptyPush, schemaVersion: MIN_CLIENT_SCHEMA_VERSION - 1 },
      426,
      {},
    ],
    [
      "a newer application",
      { ...emptyPush, schemaVersion: SYNC_SCHEMA_VERSION + 1 },
      503,
      {},
    ],
    ["too large a body", "x".repeat(MAX_BODY_BYTES.push + 1), 413, {}],
    [
      "too many mutations",
      {
        ...emptyPush,
        mutations: Array.from({ length: PUSH_BATCH_SIZE + 1 }, () => ({
          id: newId(),
        })),
      },
      400,
      {},
    ],
  ])("refuse %s", async (_, body, status, changes) => {
    const response = await handlePush(request(body, changes), client);
    expect(response.status).toBe(status);
  });

  it("answer that they are unavailable, without a word of why", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const secret = "postgres://user:password@db.test";
    const failing = {
      query: () => Promise.reject(new Error(secret)),
    } as unknown as Client;
    const response = await handlePull(request(firstPull), failing);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain(secret);
    expect(String(logged.mock.calls)).not.toContain(secret);
    logged.mockRestore();
  });
});

it("the line of a call counts what it moved, and says nothing else", async () => {
  const write = vi.spyOn(console, "info").mockImplementation(() => {});
  const push = withCallLog("/api/sync/push", (call) =>
    handlePush(call, client),
  );
  const pull = withCallLog("/api/sync/pull", (call) =>
    handlePull(call, client),
  );
  const title = "Rapport annuel";
  const refused = {
    id: newId(),
    table: "todos",
    rowId: newId(),
    type: "update",
    fields: { title },
    baseVersion: 0,
    knownVersion: 0,
    actedAt: new Date().toISOString(),
  };
  await push(request({ ...emptyPush, mutations: [refused] }));
  const answer = await pull(request(firstPull));
  const { rows } = pullResponseSchema.parse(await answer.json());
  const lines = write.mock.calls.map(([line]) => JSON.parse(String(line)));
  write.mockRestore();
  const call = {
    level: "info",
    status: 200,
    ms: expect.any(Number),
    device: expect.stringMatching(/^[0-9a-f]{8}$/),
  };
  expect(lines).toEqual([
    {
      ...call,
      route: "/api/sync/push",
      received: 1,
      applied: 0,
      conflicts: 0,
      rejected: 1,
    },
    { ...call, route: "/api/sync/pull", rows: countRows(rows) },
  ]);
});
