import { describe, expect, it } from "vitest";

import {
  consoleMessage,
  keptItems,
  queryText,
  scrubLog,
  scrubTransaction,
} from "./scrub-telemetry";

// Fake values only: example.test is reserved and never resolves.
const EMAIL = "camille@example.test";
const TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";
const TITLE = "Rapport annuel";
const TODO = "3f2a7c1e-5b4d-4e6f-8a9b-0c1d2e3f4a5b";

const IDS = {
  trace_id: "0af7651916cd43dd8448eb211c80319c",
  span_id: "b7ad6b7169203331",
};

const transaction = (changes: object = {}, trace: object = {}) => ({
  type: "transaction",
  transaction: "/projets",
  start_timestamp: 1,
  timestamp: 2,
  contexts: { trace: { ...IDS, op: "pageload", ...trace } },
  spans: [],
  ...changes,
});

const span = (changes: object) => ({
  ...IDS,
  op: "http.client",
  start_timestamp: 1,
  timestamp: 2,
  data: {},
  ...changes,
});

const sentOf = (event: object) => JSON.stringify(scrubTransaction(event));
const firstSpan = (changes: object) =>
  (
    scrubTransaction(transaction({ spans: [span(changes)] })) as unknown as {
      spans: Record<string, unknown>[];
    }
  ).spans[0];

describe("a trace", () => {
  it("keeps its steps, with their names, times and numbers", () => {
    const step = span({
      description: "POST /api/sync/push",
      parent_span_id: IDS.span_id,
      status: "ok",
      data: { "http.response.status_code": 200, sent: 2 },
    });
    expect(
      scrubTransaction(
        transaction({
          spans: [step],
          user: { id: "3fa9c1d2" },
          measurements: { lcp: { value: 812.5, unit: "millisecond" } },
        }),
      ),
    ).toEqual(
      transaction({
        contexts: { trace: { ...IDS, op: "pageload", data: {} } },
        spans: [step],
        user: { id: "3fa9c1d2" },
        measurements: { lcp: { value: 812.5, unit: "millisecond" } },
      }),
    );
  });

  it("loses the parameters and the fragment of its addresses", () => {
    const address = `https://app.example.test/projets?id=${TODO}#jeton=${TOKEN}`;
    const sent = sentOf(
      transaction({
        transaction: `/projets?todo=${TODO}`,
        request: { url: address },
        spans: [
          span({ op: "browser.request", description: address }),
          span({ description: `POST /api/sync/pull?q=${TITLE}` }),
        ],
      }),
    );
    expect(sent).toContain('"transaction":"/projets"');
    for (const text of [TODO, TOKEN, "?", "#", "Rapport"]) {
      expect(sent).not.toContain(text);
    }
  });

  it("loses an e-mail address and a secret in a name", () => {
    const { description } = firstSpan({
      op: "sync",
      description: `sync of ${EMAIL} AUTH_SECRET=abcdefgh ${TOKEN}`,
    })!;
    expect(description).toBe("sync of [email] AUTH_SECRET=[removed] [token]");
  });

  it("loses every header, body, cookie and value it was given", () => {
    const data = {
      "http.request.header.cookie": "session=abc",
      "http.request.body": TITLE,
      "db.query.parameter.0": TITLE,
      "url.full": `https://app.example.test/?todo=${TODO}`,
      "ui.element": TITLE,
      sent: TITLE,
    };
    const sent = sentOf(
      transaction(
        {
          spans: [span({ description: "GET /api/sync/pull", data })],
          extra: { note: TITLE },
          tags: { note: TITLE },
          breadcrumbs: [{ message: TITLE }],
          request: { headers: { cookie: "session=abc" }, data: TITLE },
          user: { id: EMAIL, email: EMAIL, username: "Camille" },
          measurements: { lcp: { value: TITLE, unit: TITLE } },
          contexts: { trace: { ...IDS, op: "sync", data }, app: { TITLE } },
          sdkProcessingMetadata: {
            dynamicSamplingContext: { transaction: TITLE, sampled: "true" },
            normalizedRequest: { cookies: "session=abc" },
          },
        },
        { data },
      ),
    );
    for (const text of ["session", "Rapport", TODO, EMAIL, "Camille"]) {
      expect(sent).not.toContain(text);
    }
    expect(sent).toContain('"dynamicSamplingContext":{"sampled":"true"}');
  });

  it("drops a step that is not on the list, and a trace of such a step", () => {
    const click = span({ op: "ui.interaction.click", description: TITLE });
    const ahead = span({ data: { "http.request.prefetch": true } });
    expect(sentOf(transaction({ spans: [click, ahead] }))).toContain(
      '"spans":[]',
    );
    expect(scrubTransaction(transaction({}, { op: "mark" }))).toBeNull();
  });
});

describe("the text of a query", () => {
  it("is the one of the code, on one line", () => {
    expect(queryText("select id from todos\n     where id = $1")).toBe(
      "select id from todos where id = $1",
    );
  });

  it("loses a value written in it", () => {
    const text = `update todos set title = '${TITLE}', note = 'l''été' where id = $1`;
    expect(queryText(text)).toBe(
      "update todos set title = '?', note = '?' where id = $1",
    );
    expect(queryText(`select '${TITLE}`)).toBe("select '?'");
    expect(firstSpan({ op: "db", description: text })!.description).not.toMatch(
      /Rapport|été/,
    );
  });
});

describe("a log", () => {
  it("keeps its sentence and its numbers", () => {
    const attributes = {
      route: "/api/sync/push",
      status: 200,
      ms: 41,
      device: "3fa9c1d2",
      received: 2,
      applied: 1,
      rejected: 1,
    };
    const log = { level: "info", message: "Done", attributes } as const;
    expect(scrubLog(log)).toEqual(log);
  });

  it("loses any other field, and a value that is not of its kind", () => {
    const clean = scrubLog({
      level: "warn",
      message: `Refused ${EMAIL} ?todo=${TODO}`,
      attributes: {
        title: TITLE,
        route: `/api/sync/push?todo=${TODO}`,
        device: EMAIL,
        received: TITLE,
        "user.email": EMAIL,
        "user.id": { value: EMAIL, type: "string" },
      },
    });
    expect(clean).toEqual({
      level: "warn",
      message: "Refused [email] ",
      attributes: {},
    });
  });
});

describe("a call of the console", () => {
  it("keeps the sentence of the code, and the kind of the rest", () => {
    const error = new TypeError(`Cannot read ${TITLE}`);
    expect(
      consoleMessage(["Sync failed", error, TITLE, { title: TITLE }, 3, null]),
    ).toBe("Sync failed TypeError [string] [object] 3 [null]");
  });

  it("says nothing of an error alone, and cleans its sentence", () => {
    const error = new Error(TITLE);
    expect(consoleMessage([error])).toBe("Error");
    error.name = `Of ${TITLE}`;
    expect(consoleMessage([error])).toBe("Error");
    expect(consoleMessage([`Sent to ${EMAIL}`])).toBe("Sent to [email]");
  });
});

describe("an envelope", () => {
  const log = (...timestamps: number[]) => [
    { type: "log", item_count: timestamps.length },
    { version: 2, items: timestamps.map((timestamp) => ({ timestamp })) },
  ];

  it("carries only what has a rule", () => {
    const event = [{ type: "event" }, {}];
    const span = [{ type: "span" }, {}];
    expect(keptItems([{}, [event, span]], 0)).toEqual([{}, [event]]);
    expect(
      keptItems([{}, [[{ type: "replay_event" }, {}]]], 0),
    ).toBeUndefined();
  });

  it("loses the lines of the log from before a sign-out", () => {
    expect(keptItems([{}, [log(1, 2, 3)]], 2000)).toEqual([{}, [log(3)]]);
    expect(keptItems([{}, [log(1, 2)]], 2000)).toBeUndefined();
    expect(keptItems([{}, [log(1, 2)]], -Infinity)).toEqual([{}, [log(1, 2)]]);
  });
});
