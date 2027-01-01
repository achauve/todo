import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";

import { SIGN_IN_PAGE } from "@/lib/auth/protocol";

import {
  REPORTED_TAG,
  SIGN_IN_PATH,
  scrubBreadcrumb,
  scrubBrowserEvent,
  scrubScriptUrl,
  scrubServerEvent,
  scrubText,
  scrubUrl,
  selectorOnly,
} from "./scrub";

// Fake values only: example.test is reserved and never resolves.
const TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";
const LINK = `https://app.example.test/connexion#jeton=${TOKEN}`;
const EMAIL = "camille@example.test";

const TRACE = {
  trace_id: "0af7651916cd43dd8448eb211c80319c",
  span_id: "b7ad6b7169203331",
};

/** Everything an event is made of, as text. */
const everything = (value: unknown) => JSON.stringify(value);

function expectNoLeak(value: unknown) {
  const text = everything(value);
  expect(text).not.toContain(TOKEN);
  expect(text).not.toContain("jeton");
  expect(text).not.toContain(EMAIL);
}

describe("the sign-in page", () => {
  it("is the one the browser module knows", () => {
    expect(SIGN_IN_PATH).toBe(SIGN_IN_PAGE);
  });
});

describe("an address of a page", () => {
  it("is cut to its path: no fragment, no parameter, no origin", () => {
    expect(scrubUrl(LINK)).toBe("/connexion");
    expect(scrubUrl(`${LINK}&x=1`)).toBe("/connexion");
    expect(scrubUrl("https://app.example.test/recherche?q=lait&todo=2")).toBe(
      "/recherche",
    );
    expect(scrubUrl("/projets?id=1#haut")).toBe("/projets");
    expect(scrubUrl("/connexion#jeton=abc")).toBe("/connexion");
    expect(scrubUrl("connexion#jeton=abc")).toBe("/connexion");
    expect(scrubUrl("https://app.example.test")).toBe("/");
    expect(scrubUrl("")).toBe("/");
  });

  it("is cut even where it cannot be read as an address", () => {
    expect(scrubUrl("http://[bad#jeton=abc")).not.toContain("jeton");
    expect(scrubUrl("http://[bad?x=1")).not.toContain("x=1");
  });

  it("is a path the person knows: the screen of the app", () => {
    expect(scrubUrl("https://app.example.test/projets/detail")).toBe(
      "/projets/detail",
    );
  });

  it("keeps the origin and path of a script, for source maps", () => {
    expect(
      scrubScriptUrl("https://app.example.test/_next/static/chunks/a.js?dpl=x"),
    ).toBe("https://app.example.test/_next/static/chunks/a.js");
  });

  it("goes nowhere with its fragment: error and trail of actions", () => {
    const event = scrubBrowserEvent(
      {
        type: undefined,
        transaction: LINK,
        request: { url: LINK, headers: { Referer: LINK }, cookies: { a: "b" } },
        exception: {
          values: [
            {
              type: "Error",
              value: `failed on ${LINK}`,
              stacktrace: {
                frames: [
                  {
                    filename:
                      "https://app.example.test/_next/static/a.js?x=1#y",
                    abs_path: "https://app.example.test/_next/static/a.js?x=1",
                  },
                ],
              },
            },
          ],
        },
        breadcrumbs: [
          { category: "navigation", data: { from: LINK, to: `${LINK}&a=1` } },
          { category: "fetch", data: { url: `${LINK}?q=1`, method: "post" } },
          { category: "xhr", data: { url: LINK } },
          { category: "history", message: LINK },
        ],
        tags: { page: LINK },
      } as ErrorEvent,
      { onSignInScreen: false },
    );
    expectNoLeak(event);
    expect(event.request).toEqual({ url: "/connexion" });
    expect(event.transaction).toBe("/connexion");
  });
});

describe("a text", () => {
  it.each([
    ["AUTH_SECRET=abcdefgh is wrong", "AUTH_SECRET=[removed] is wrong"],
    ["DATABASE_URL: abcdefgh", "DATABASE_URL=[removed]"],
    ['{"password": "hunter 2"}', '{"password=[removed]}'],
    ["Authorization: Bearer abc123", "Authorization=[removed]"],
    ["sent with Bearer abc123 twice", "sent with Bearer [removed] twice"],
    ["cookie: a=1; b=2", "cookie=[removed]"],
    ["opened ?todo=3f2a then #jeton=abc", "opened  then "],
    [
      `idle_in_transaction_session_timeout ${TOKEN}`,
      "idle_in_transaction_session_timeout [token]",
    ],
  ])("loses the secret or the parameter of %j", (text, clean) => {
    expect(scrubText(text)).toBe(clean);
  });

  it("goes whole when a browser quotes what it could not read as JSON", () => {
    for (const message of [
      `Unexpected token 'R', "Rapport annuel" is not valid JSON`,
      "JSON.parse: unexpected character at line 1 column 1 of Rapport",
      'JSON Parse error: Unexpected identifier "Rapport"',
    ]) {
      expect(scrubText(message)).toBe("A text is not valid JSON");
    }
  });

  it("loses an address, a link with its parameters, a named secret, a token", () => {
    const cleaned = scrubText(
      `Cannot read ${EMAIL}; ${LINK}; see /connexion#jeton=${TOKEN} and /recherche?q=x; jeton=${TOKEN}; ${TOKEN}; cookie: sid=abc`,
    );
    // The name of a named secret stays, its value does not.
    expect(cleaned).not.toContain(TOKEN);
    expect(cleaned).not.toContain(EMAIL);
    expect(cleaned).not.toContain("#");
    expect(cleaned).toContain("jeton=[removed]");
    expect(cleaned).toContain("[email]");
    expect(cleaned).not.toContain("sid=abc");
    expect(cleaned).toContain("/recherche");
    expect(cleaned).not.toContain("q=x");
    expect(cleaned).toContain("[token]");
  });

  it("leaves an ordinary message as it is", () => {
    for (const message of [
      "Cannot read properties of undefined (reading 'label')",
      "Failed to fetch",
      "Loading chunk 12 failed",
      "A uuid 3f2b8c1e-4d5a-4e6f-8a9b-0c1d2e3f4a5b stays",
      "ConstraintError: Key already exists in the object store",
      "What is the time? Nobody knows",
      "error code: 500 on path /projets",
    ]) {
      expect(scrubText(message)).toBe(message);
    }
  });

  it("cleans an address whose parameters hold brackets, and an address typed as in a link", () => {
    expect(
      scrubText("see https://a.example.test/recherche?q=(maison)%20toit"),
    ).toBe("see /recherche");
    expect(scrubText("at /recherche?q=(maison)%20toit now")).toBe(
      "at /recherche now",
    );
    expect(scrubText("camille%40example.test")).toBe("[email]");
  });

  it("does not throw on what is not a text", () => {
    expect(scrubText(undefined as never)).toBe("");
    expect(scrubUrl(undefined as never)).toBe("/");
  });
});

describe("the trail of actions", () => {
  it("keeps a click and an input as a selector, never their text", () => {
    expect(
      scrubBreadcrumb({
        category: "ui.click",
        timestamp: 12,
        message:
          'button.px-3[aria-label="Supprimer Rapport"][title="a]Rapport"] > div#Rapport.pt-1',
        data: { text: "Rapport" },
      }),
    ).toEqual({
      category: "ui.click",
      timestamp: 12,
      message: "button.px-3 > div.pt-1",
    });
    expect(
      scrubBreadcrumb({
        category: "ui.input",
        message: 'input#new[placeholder="Que faut-il faire ?"]',
      }),
    ).toEqual({ category: "ui.input", message: "input" });
  });

  it("keeps the paths of a navigation, without the todo nor the project", () => {
    expect(
      scrubBreadcrumb({
        category: "navigation",
        data: { from: "/projets?id=abc", to: "/projets?id=abc&todo=def" },
      }),
    ).toEqual({
      category: "navigation",
      data: { from: "/projets", to: "/projets" },
    });
  });

  it("keeps the method, the status and the path of a call, nothing else", () => {
    expect(
      scrubBreadcrumb({
        category: "fetch",
        level: "info",
        data: {
          url: "https://app.example.test/api/sync/push?x=1",
          method: "POST",
          status_code: 200,
          request_body: { mutations: ["Rapport"] },
          response_headers: { "set-cookie": "sid=abc" },
        },
      }),
    ).toEqual({
      category: "fetch",
      type: "http",
      data: { url: "/api/sync/push", method: "POST", status_code: 200 },
    });
  });

  it("drops the pages loaded ahead, the console, and what it does not know", () => {
    for (const breadcrumb of [
      { category: "fetch", data: { url: "/projets?_rsc=abc", method: "GET" } },
      { category: "fetch" },
      { category: "console", message: "Rapport" },
      { category: "custom", message: EMAIL },
      {},
    ]) {
      expect(scrubBreadcrumb(breadcrumb)).toBeNull();
    }
  });
});

describe("an address that is not a page", () => {
  it("makes a path of it: data, mail and blob addresses", () => {
    expect(scrubUrl("data:text/plain,SECRET")).toBe("/");
    expect(scrubUrl("mailto:camille@example.test")).toBe("/");
    expect(scrubUrl("blob:https://app.example.test/3f2b")).toBe("/");
    expect(scrubUrl("javascript:alert(1)")).toBe("/");
    expect(scrubUrl("https://app.example.test/recherche?x=1")).toBe(
      "/recherche",
    );
  });
});

describe("an event of the browser", () => {
  const base = (): ErrorEvent =>
    ({
      type: undefined,
      event_id: "e1",
      timestamp: 1,
      platform: "javascript",
      level: "error",
      release: "abc123",
      environment: "production",
      exception: {
        values: [
          {
            type: "TypeError",
            value: `Cannot read 'x' of ${EMAIL}`,
            stacktrace: {
              frames: [
                {
                  filename: "app:///_next/static/chunks/a.js",
                  lineno: 1,
                  colno: 2,
                  vars: { title: "Rapport" },
                  context_line: "const title = 'Rapport'",
                },
              ],
            },
          },
        ],
      },
      user: {
        id: "3f2a9c01",
        email: EMAIL,
        ip_address: "203.0.113.7",
      },
      request: {
        url: "https://app.example.test/projets?x=1",
        headers: { Cookie: "sid=abc", Referer: LINK, "User-Agent": "x" },
        cookies: { sid: "abc" },
        data: { mutations: ["Rapport"] },
        query_string: "x=1",
      },
      extra: { title: "Rapport", password: "x" },
      contexts: {
        state: { title: "Rapport" },
        trace: { ...TRACE, data: { "http.url": LINK } },
      },
      tags: { origin: "x" },
      modules: { next: "16" },
      server_name: "host.example.test",
    }) as unknown as ErrorEvent;

  it("is built from a closed list of fields", () => {
    const event = scrubBrowserEvent(base(), { onSignInScreen: false });
    expect(event.user).toEqual({ id: "3f2a9c01" });
    expect(event.request).toEqual({ url: "/projets" });
    expect(event.extra).toBeUndefined();
    expect(event.contexts).toEqual({ trace: TRACE });
    expect(event.release).toBe("abc123");
    expect(event.environment).toBe("production");
    const text = everything(event);
    for (const forbidden of [
      EMAIL,
      "203.0.113.7",
      "sid=abc",
      "Rapport",
      "password",
      "host.example.test",
      "modules",
    ]) {
      expect(text).not.toContain(forbidden);
    }
    const frame = event.exception?.values?.[0]?.stacktrace?.frames?.[0];
    expect(frame).toEqual({
      filename: "app:///_next/static/chunks/a.js",
      lineno: 1,
      colno: 2,
    });
  });

  it("keeps an ordinary message, and cleans a message that holds an address", () => {
    const event = scrubBrowserEvent(base(), { onSignInScreen: false });
    expect(event.exception?.values?.[0]?.value).toBe(
      "Cannot read 'x' of [email]",
    );
    const plain = base();
    plain.exception!.values![0]!.value = "Cannot read properties of undefined";
    expect(
      scrubBrowserEvent(plain, { onSignInScreen: false }).exception?.values?.[0]
        ?.value,
    ).toBe("Cannot read properties of undefined");
  });

  it("goes without its message on the sign-in screen, type and stack only", () => {
    const withMessage = { ...base(), message: "code 123456" } as ErrorEvent;
    const event = scrubBrowserEvent(withMessage, { onSignInScreen: true });
    const value = event.exception?.values?.[0];
    expect(value?.type).toBe("TypeError");
    expect(value?.value).toBeUndefined();
    expect(value?.stacktrace?.frames).toHaveLength(1);
    expect(event.message).toBeUndefined();
    expect(everything(event)).not.toContain("123456");
  });

  it("keeps no identity that nobody gave it", () => {
    const anonymous = base();
    delete anonymous.user;
    expect(
      scrubBrowserEvent(anonymous, { onSignInScreen: false }).user,
    ).toBeUndefined();
  });
});

describe("an event of the server", () => {
  const event = (ours: boolean): ErrorEvent =>
    ({
      type: undefined,
      event_id: "e1",
      level: "error",
      release: "abc123",
      environment: "production",
      server_name: "host.example.test",
      exception: {
        values: [
          {
            type: "DatabaseError",
            value: ours
              ? "Sync: the request failed"
              : `Key (email)=(${EMAIL}) already exists`,
            stacktrace: {
              frames: [
                {
                  filename: "/var/task/.next/server/chunks/a.js",
                  lineno: 1,
                  colno: 2,
                  context_line: "const x = 'Rapport'",
                  vars: { a: 1 },
                },
              ],
            },
          },
        ],
      },
      tags: ours
        ? { [REPORTED_TAG]: "1", route: "sync/push", runtime: "node" }
        : { runtime: "node" },
      user: { id: "3f2a9c01", email: EMAIL },
      request: { url: LINK, headers: { cookie: "sid=abc" }, data: "x" },
      contexts: {
        error: { name: "DatabaseError", code: "23505" },
        runtime: { name: "node" },
        device: { name: "host.example.test" },
      },
      modules: { pg: "8" },
      extra: { detail: `Key (email)=(${EMAIL})` },
    }) as unknown as ErrorEvent;

  it("keeps the fixed sentence of its own events, and the person it names", () => {
    const clean = scrubServerEvent(event(true));
    expect(clean.exception?.values?.[0]?.value).toBe(
      "Sync: the request failed",
    );
    expect(clean.tags).toEqual({ [REPORTED_TAG]: "1", route: "sync/push" });
    expect(clean.user).toEqual({ id: "3f2a9c01" });
    expect(clean.contexts).toEqual({
      error: { name: "DatabaseError", code: "23505" },
    });
    expectNoLeak(clean);
    expect(everything(clean)).not.toContain("host.example.test");
    expect(everything(clean)).not.toContain("sid=abc");
  });

  it("keeps the two identifiers of the trace the error happened on, and nothing else of it", () => {
    const traced = event(true) as unknown as {
      contexts: Record<string, unknown>;
    };
    traced.contexts.trace = {
      trace_id: "0af7651916cd43dd8448eb211c80319c",
      span_id: "b7ad6b7169203331",
      data: { "http.url": LINK },
      description: `GET ${LINK}`,
    };

    const clean = scrubServerEvent(traced as unknown as ErrorEvent);

    expect(clean.contexts?.trace).toEqual({
      trace_id: "0af7651916cd43dd8448eb211c80319c",
      span_id: "b7ad6b7169203331",
    });
    expectNoLeak(clean);
  });

  it("keeps no trace whose identifiers are not identifiers", () => {
    const traced = event(true) as unknown as {
      contexts: Record<string, unknown>;
    };
    traced.contexts.trace = { trace_id: EMAIL, span_id: "x" };

    const clean = scrubServerEvent(traced as unknown as ErrorEvent);

    expect(clean.contexts).not.toHaveProperty("trace");
  });

  it("drops the message of any other error: it may repeat a value", () => {
    const clean = scrubServerEvent(event(false));
    expect(clean.exception?.values?.[0]?.type).toBe("DatabaseError");
    expect(clean.exception?.values?.[0]?.value).toBeUndefined();
    expectNoLeak(clean);
  });

  it("drops the text of the source and the values of the frames", () => {
    const frame = scrubServerEvent(event(true)).exception?.values?.[0]
      ?.stacktrace?.frames?.[0];
    expect(frame).toEqual({
      filename: "/var/task/.next/server/chunks/a.js",
      lineno: 1,
      colno: 2,
    });
  });
});

describe("the time the cleaning takes", () => {
  /** Far above what a cleaning takes, far below what a slow pattern does. */
  const LIMIT_MS = 1000;
  const timeOf = (work: () => unknown) => {
    const started = performance.now();
    work();
    return performance.now() - started;
  };

  it("is bounded for a selector, whatever its quotes", () => {
    // Short enough for the pattern this replaced to end, in many seconds.
    const quotes = `[${'""'.repeat(22)}`;
    expect(timeOf(() => selectorOnly(quotes))).toBeLessThan(LIMIT_MS);

    const long = `[${'""'.repeat(50_000)}`;
    expect(timeOf(() => selectorOnly(long))).toBeLessThan(LIMIT_MS);
  });

  it("is bounded for a text and an address, whatever their length", () => {
    const run = "a%40".repeat(1500);
    expect(timeOf(() => scrubText(run))).toBeLessThan(LIMIT_MS);
    expect(timeOf(() => scrubUrl(`/${run}`))).toBeLessThan(LIMIT_MS);
    expect(timeOf(() => scrubText("/".repeat(80_000)))).toBeLessThan(LIMIT_MS);
  });
});

describe("what is too long to be read whole", () => {
  it("leaves nothing of an attribute cut short", () => {
    expect(selectorOnly('button.px-3[aria-label="Modifier Rapport')).toBe(
      "button.px-3",
    );
    const label = "Rapport ".repeat(1000);
    expect(selectorOnly(`button.px-3[aria-label="${label}"]`)).toBe(
      "button.px-3",
    );
  });

  it("leaves nothing of an address, a token or a path cut in two", () => {
    // Each start puts the cut at another place of what follows.
    for (let start = 1940; start <= 2000; start += 1) {
      const before = "mot ".repeat(500).slice(0, start - 1);
      expect(scrubText(`${before} ${EMAIL} fin`)).not.toContain("camille");
      expect(scrubText(`${before} ${TOKEN} fin`)).not.toContain("abcdef");

      const folders = "/recherche".repeat(400).slice(0, start - 1);
      expect(scrubUrl(`${folders}/${EMAIL}/fin`)).not.toContain("camille");
    }
  });

  it("keeps the path of an address whose parameters are long", () => {
    expect(scrubUrl(`/recherche?q=${"x".repeat(5000)}`)).toBe("/recherche");
  });
});

describe("a selector", () => {
  it("loses its attributes, whatever quotes and brackets they hold", () => {
    const cleaned = (label: string) =>
      selectorOnly(`div[aria-label="${label}"] > span.px-3[title="Rapport"]`);

    for (const label of ["a]b", "l'eau", "[a", '""']) {
      expect(cleaned(label)).toBe("div > span.px-3");
    }
    // A quote alone takes the rest of the selector with it: less is kept.
    expect(cleaned('6" de long')).toBe("div");
  });
});

describe("an address in a text", () => {
  it("is replaced whole, with `@` as with `%40`, and nothing around it", () => {
    expect(scrubText("a@b.c, d%40e.f; (g@h.i) j@k l@m.n@o.p")).toBe(
      "[email] [email] ([email]) j@k [email]@o.p",
    );
    expect(scrubText("%40b.c @b.c a@.c a@b. a%40b")).toBe(
      "%40b.c @b.c a@.c a@b. a%40b",
    );
  });
});
