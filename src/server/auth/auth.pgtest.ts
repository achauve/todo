/**
 * Sign-in, from the request to Postgres: the email, the code, the session it
 * opens, the pace of requests, the devices, signing out. Emails are kept in
 * memory: nothing leaves.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { migrate } from "@/db/migrate";
import { openTestDatabase, type TestDatabase } from "@/db/testing";
import { devicesSchema } from "@/lib/auth/protocol";
import { withCallLog } from "@/server/observability/call-log";

import {
  AuthConfigError,
  accountId,
  readAuthConfig,
  type AuthConfig,
} from "./config";
import { createDeviceRoutes, type DeviceRoutes } from "./devices";
import { MailError, type MailMessage, type SendMail } from "./mail";
import { DEFAULT_LIMITS, createAuthRoutes, type AuthRoutes } from "./routes";
import {
  CALLS_PER_MINUTE,
  TooManyCallsError,
  UnauthenticatedError,
  refusedSession,
  requireSession,
} from "./session";
import { consumeChallenge } from "./store";
import { hashToken } from "./tokens";

const ORIGIN = "http://localhost:3000";
const CAMILLE = "camille@example.test";
const STRANGER = "inconnu@example.test";
const SECRET = "test-secret-".padEnd(40, "x");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";

let database: TestDatabase;
let auth: AuthRoutes;
let devices: DeviceRoutes;
let clock: Date;
let outbox: MailMessage[];
let send: SendMail;
let config: AuthConfig;
let ip: number;
/** The emails that leave after the answer (`after` in a route handler). */
let deferred: (() => Promise<void>)[];

const configOf = (env: Record<string, string> = {}) =>
  readAuthConfig({ AUTH_EMAIL: CAMILLE, AUTH_SECRET: SECRET, ...env });

beforeAll(async () => {
  database = await openTestDatabase();
  await migrate(database.client);
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await database.client.query(
    "truncate auth_challenges, auth_sessions, auth_requests",
  );
  clock = new Date("2027-01-04T10:00:00.000Z");
  outbox = [];
  deferred = [];
  ip = 1;
  config = configOf();
  send = async (message) => void outbox.push(message);
  auth = createAuthRoutes({
    connect: async () => ({ client: database.client, release: () => {} }),
    readConfig: () => config,
    send: () => (message) => send(message),
    now: () => clock,
    defer: (task) => void deferred.push(task),
  });
  devices = createDeviceRoutes({
    db: () => database.client,
    guard: (request) => guard(request),
    now: () => clock,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const guard = (request: Request, counts?: "push" | "pull") =>
  requireSession(request, {
    db: database.client,
    now: clock,
    account: config.account,
    counts,
  });

const later = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

interface Sent {
  cookie?: string;
  userAgent?: string;
  headers?: Record<string, string>;
}

function post(body: unknown, { cookie, userAgent, headers }: Sent = {}) {
  return new Request(`${ORIGIN}/api/auth`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      host: "localhost:3000",
      "content-type": "application/json",
      "x-real-ip": `192.0.2.${ip}`,
      ...(cookie === undefined ? {} : { cookie }),
      ...(userAgent === undefined ? {} : { "user-agent": userAgent }),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

async function runDeferred() {
  for (const task of deferred.splice(0)) await task();
}

async function askForCode(email = CAMILLE) {
  const response = await auth.request(post({ email }));
  expect(response.status).toBe(200);
  const { challengeId } = (await response.json()) as { challengeId: string };
  await runDeferred();
  const code = /: (\d{6})$/m.exec(outbox.at(-1)?.text ?? "")?.[1] ?? "";
  return { challengeId, code };
}

const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

/** Signs a browser in, and gives its cookie as it sends it back. */
async function signIn(sent: Sent = {}): Promise<string> {
  later(2 * MINUTE);
  const response = await auth.verify(post(await askForCode(), sent));
  expect(response.status).toBe(200);
  await runDeferred();
  return response.headers.get("set-cookie")!.split(";")[0]!;
}

/** What the guard says of a cookie. */
async function stateOf(cookie: string): Promise<"open" | "refused" | "wipe"> {
  try {
    await guard(post({}, { cookie }));
    return "open";
  } catch (error) {
    if (!(error instanceof UnauthenticatedError)) throw error;
    return error.wipe ? "wipe" : "refused";
  }
}

const rowsOf = async (table: string) =>
  (await database.client.query(`select * from ${table}`)).rows;

describe("signing in with a code", () => {
  it("opens a session, once", async () => {
    const { challengeId, code } = await askForCode();
    const response = await auth.verify(post({ challengeId, code }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: CAMILLE });
    expect(response.headers.get("cache-control")).toBe("no-store");
    const cookie = response.headers.get("set-cookie")!;
    expect(cookie).toMatch(
      /^todo_session=[\w-]{43}; Path=\/; Max-Age=7776000; HttpOnly; SameSite=Lax$/,
    );
    expect(await guard(post({}, { cookie: cookie.split(";")[0] }))).toEqual({
      id: expect.any(String),
      accountId: accountId(CAMILLE, SECRET),
    });

    const again = await auth.verify(post({ challengeId, code }));
    expect(again.status).toBe(410);
    expect(await rowsOf("auth_sessions")).toHaveLength(1);
  });

  it("takes the address however it is written", async () => {
    const { code } = await askForCode(" Camille@Example.test ");
    expect(code).toMatch(/^\d{6}$/);
    expect(outbox[0]!.to).toBe(CAMILLE);
  });

  it("opens one session when the same code arrives twice at once", async () => {
    // Two connections, as two requests would have.
    const other = await openSecondConnection();
    try {
      const body = await askForCode();
      const second = createAuthRoutes({
        connect: async () => ({ client: other, release: () => {} }),
        readConfig: () => config,
        now: () => clock,
        defer: () => {},
      });
      const answers = await Promise.all([
        auth.verify(post(body)),
        second.verify(post(body)),
      ]);
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 410]);
    } finally {
      await other.end();
    }
  });

  // Behind the count of the tries, which two requests at once both pass.
  it("uses a challenge up at its first use", async () => {
    const { challengeId } = await askForCode();
    const use = () => consumeChallenge(database.client, challengeId, clock);
    expect(await use()).toBe(config.account.id);
    expect(await use()).toBeNull();
  });

  it("refuses a wrong code, and the right one after three tries", async () => {
    const { challengeId, code } = await askForCode();
    for (const attemptsLeft of [2, 1, 0]) {
      const response = await auth.verify(
        post({ challengeId, code: wrong(code) }),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "invalid_code",
        attemptsLeft,
      });
    }
    expect((await auth.verify(post({ challengeId, code }))).status).toBe(410);
    expect(await rowsOf("auth_sessions")).toEqual([]);
  });

  it("refuses a code after ten minutes", async () => {
    const body = await askForCode();
    later(10 * MINUTE);
    expect((await auth.verify(post(body))).status).toBe(410);
  });

  it("refuses the code of another request", async () => {
    const first = await askForCode();
    later(2 * MINUTE);
    const second = await askForCode();
    // One chance in a million that both codes are the same.
    if (first.code === second.code) return;
    const response = await auth.verify(
      post({ challengeId: second.challengeId, code: first.code }),
    );
    expect(response.status).toBe(400);
  });

  it("refuses a code once the address of the environment changed", async () => {
    const body = await askForCode();
    config = configOf({ AUTH_EMAIL: "alex@example.test" });
    expect((await auth.verify(post(body))).status).toBe(410);
    // Counted as any code that opens nothing.
    expect((await rowsOf("auth_requests")).map(({ kind }) => kind)) //
      .toContain("failure");
  });

  it("keeps the try spent, and the code usable, when the session cannot be written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const body = await askForCode();
    const failing = createAuthRoutes({
      connect: async () => ({
        client: {
          query: ((sql: string, values?: unknown[]) =>
            sql.includes("insert into auth_sessions")
              ? Promise.reject(new Error("lost"))
              : database.client.query(sql, values)) as never,
        },
        release: () => {},
      }),
      readConfig: () => config,
      now: () => clock,
      defer: (task) => void deferred.push(task),
    });
    expect((await failing.verify(post(body))).status).toBe(503);
    // No notice for a session that does not exist.
    expect(deferred).toEqual([]);
    expect((await rowsOf("auth_challenges"))[0]).toMatchObject({
      attempts_left: 2,
      consumed_at: null,
    });
    expect((await auth.verify(post(body))).status).toBe(200);
  });

  it("keeps no address, code nor token in clear", async () => {
    const cookie = await signIn({ userAgent: IPHONE });
    const { code } = await (later(2 * MINUTE), askForCode());
    const stored = JSON.stringify([
      await rowsOf("auth_challenges"),
      await rowsOf("auth_sessions"),
      await rowsOf("auth_requests"),
    ]);
    for (const secret of [
      CAMILLE,
      `"${code}"`,
      cookie.split("=")[1]!,
      "192.0.2",
      "Mozilla",
    ]) {
      expect(stored).not.toContain(secret);
    }
  });
});

describe("an address that is not the one of the account", () => {
  it("gets the same answers, and never an email nor a session", async () => {
    const known = await auth.request(post({ email: CAMILLE }));
    const unknown = await auth.request(post({ email: STRANGER }));
    await runDeferred();
    expect(outbox.map(({ to }) => to)).toEqual([CAMILLE]);

    expect(unknown.status).toBe(known.status);
    expect([...unknown.headers]).toEqual([...known.headers]);
    const [a, b] = [await known.json(), await unknown.json()];
    expect({ ...b, challengeId: "" }).toEqual({ ...a, challengeId: "" });

    for (const [status, body] of [
      [400, { error: "invalid_code", attemptsLeft: 2 }],
      [400, { error: "invalid_code", attemptsLeft: 1 }],
      [400, { error: "invalid_code", attemptsLeft: 0 }],
      [410, { error: "expired" }],
    ] as const) {
      const response = await auth.verify(
        post({ challengeId: b.challengeId, code: "123456" }),
      );
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual(body);
    }
  });

  it("is held to the same pace", async () => {
    for (const email of [CAMILLE, STRANGER]) {
      expect((await auth.request(post({ email }))).status).toBe(200);
      const again = await auth.request(post({ email }));
      expect(again.status).toBe(429);
      expect(again.headers.get("retry-after")).toBe("60");
      expect(await again.json()).toEqual({
        error: "too_many_requests",
        retryAfter: 60,
      });
    }
  });
});

describe("the pace of requests", () => {
  const ask = async (email = CAMILLE) =>
    (await auth.request(post({ email }))).status;

  it("is five an hour and ten a day for an address from one origin", async () => {
    for (let count = 0; count < 5; count += 1) {
      expect(await ask()).toBe(200);
      later(2 * MINUTE);
    }
    expect(await ask()).toBe(429);
    later(HOUR);
    for (let count = 0; count < 5; count += 1) {
      expect(await ask()).toBe(200);
      later(2 * MINUTE);
    }
    later(HOUR);
    expect(await ask()).toBe(429);
    later(DAY);
    expect(await ask()).toBe(200);
  });

  it("is ten an hour for an address from everywhere", async () => {
    for (let count = 0; count < 10; count += 1) {
      ip = count + 1;
      expect(await ask()).toBe(200);
    }
    ip = 50;
    expect(await ask()).toBe(429);
  });

  it("is twenty an hour for one origin, all addresses together", async () => {
    for (let count = 0; count < 20; count += 1) {
      expect(await ask(`a${count}@example.test`)).toBe(200);
    }
    expect(await ask()).toBe(429);
    ip = 2;
    expect(await ask()).toBe(200);
  });

  it("stops an origin after thirty codes that open nothing, without spending a try", async () => {
    const body = await askForCode();
    const nothing = {
      challengeId: "44444444-4444-4444-8444-444444444444",
      code: "123456",
    };
    for (let count = 0; count < DEFAULT_LIMITS.failuresPerHour; count += 1) {
      expect((await auth.verify(post(nothing))).status).toBe(410);
    }
    expect((await auth.verify(post(body))).status).toBe(429);
    expect(
      (await rowsOf("auth_challenges")).map((row) => row.attempts_left),
    ).toEqual([3]);
    ip = 2;
    expect((await auth.verify(post(body))).status).toBe(200);
  });
});

describe("a session", () => {
  it("lasts 90 days from its last use", async () => {
    const cookie = await signIn();
    later(89 * DAY);
    expect(await stateOf(cookie)).toBe("open");
    later(89 * DAY);
    expect(await stateOf(cookie)).toBe("open");

    const unused = await signIn();
    later(90 * DAY);
    expect(await stateOf(unused)).toBe("refused");
  });

  it("lasts six months at most, however much it is used", async () => {
    const cookie = await signIn();
    for (let month = 0; month < 6; month += 1) {
      expect(await stateOf(cookie)).toBe("open");
      later(30 * DAY);
    }
    later(2 * DAY);
    expect(await stateOf(cookie)).toBe("refused");
  });

  it("is renewed once an hour at most, with the device it is on", async () => {
    const cookie = await signIn({ userAgent: MAC });
    const seen = async () => (await rowsOf("auth_sessions"))[0].last_seen_at;
    const first = await seen();
    later(59 * MINUTE);
    await guard(post({}, { cookie, userAgent: MAC }));
    expect(await seen()).toEqual(first);
    later(MINUTE);
    await guard(
      post({}, { cookie, headers: { "x-todo-display": "installed" } }),
    );
    expect((await rowsOf("auth_sessions"))[0]).toMatchObject({
      last_seen_at: clock,
      device_installed: true,
    });
  });

  it("ends when the person signs out, on the server too", async () => {
    const cookie = await signIn();
    const other = await signIn();
    const response = await auth.signOut(post({}, { cookie }));
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await stateOf(cookie)).toBe("refused");
    expect(await stateOf(other)).toBe("open");
  });

  it("names its device in the log of its sign-out", async () => {
    const write = vi.spyOn(console, "info").mockImplementation(() => {});
    const cookie = await signIn();
    const signOut = withCallLog("/api/auth/logout", auth.signOut);
    await signOut(post({}, { cookie }));
    await signOut(post({}, { cookie }));
    const lines = write.mock.calls.map(([line]) => JSON.parse(String(line)));
    write.mockRestore();
    expect(lines.map(({ status, device }) => [status, device])).toEqual([
      [200, expect.stringMatching(/^[0-9a-f]{8}$/)],
      [200, undefined],
    ]);
  });

  it("is replaced when the same browser signs in again", async () => {
    const before = await signIn();
    const other = await signIn();
    const after = await signIn({ cookie: before });
    expect(await stateOf(before)).toBe("refused");
    expect(await stateOf(after)).toBe("open");
    expect(await stateOf(other)).toBe("open");
  });

  it.each([
    ["address", { AUTH_EMAIL: "alex@example.test" }],
    ["secret", { AUTH_SECRET: `${SECRET}-2` }],
  ])("ends for good when the %s of the environment changes", async (_, env) => {
    const cookie = await signIn();
    config = configOf(env);
    expect(await stateOf(cookie)).toBe("refused");
    config = configOf();
    expect(await stateOf(cookie)).toBe("refused");
  });

  it("is refused without a cookie, or with one nobody was given", async () => {
    await expect(guard(post({}))).rejects.toBeInstanceOf(UnauthenticatedError);
    expect(await stateOf(`todo_session=${"a".repeat(43)}`)).toBe("refused");
  });

  it("does not count as refused when the environment is incomplete", async () => {
    vi.stubEnv("AUTH_EMAIL", "");
    const cookie = await signIn();
    const error = await requireSession(post({}, { cookie }), {
      db: database.client,
      now: clock,
    }).catch((reason: unknown) => reason);
    vi.unstubAllEnvs();
    expect(error).toBeInstanceOf(AuthConfigError);
    expect(refusedSession(error)).toBeNull();
    expect(await stateOf(cookie)).toBe("open");
  });
});

describe("the calls of a session", () => {
  it.each(["push", "pull"] as const)(
    "%s: are held to a pace of their own, which refuses no session",
    async (counts) => {
      const cookie = await signIn();
      const call = () => guard(post({}, { cookie }), counts);
      for (let count = 0; count < CALLS_PER_MINUTE[counts]; count += 1) {
        await call();
      }
      later(20_000);
      const error = await call().catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(TooManyCallsError);
      const response = refusedSession(error)!;
      expect(response.status).toBe(429);
      expect(response.headers.get("retry-after")).toBe("40");
      // Neither the other route nor a route without a pace is held back.
      await guard(post({}, { cookie }), counts === "push" ? "pull" : "push");
      await guard(post({}, { cookie }));
      later(40_000);
      await call();
    },
  );
});

describe("the connected devices", () => {
  const listOf = async (cookie: string) =>
    devicesSchema.parse(await (await devices.list(post({}, { cookie }))).json())
      .devices;
  const disconnect = async (cookie: string, body: unknown) => {
    const response = await devices.disconnect(post(body, { cookie }));
    return { status: response.status, body: await response.json() };
  };

  it("are listed, this one first, without anything secret", async () => {
    const mac = await signIn({ userAgent: MAC });
    const phone = await signIn({
      userAgent: IPHONE,
      headers: { "x-todo-display": "installed" },
    });
    const response = await devices.list(post({}, { cookie: mac }));
    const text = await response.text();
    for (const cookie of [mac, phone]) {
      const token = cookie.split("=")[1]!;
      expect(text).not.toContain(token);
      expect(text).not.toContain(hashToken(token));
    }
    expect(text).not.toContain(CAMILLE);
    expect(await listOf(mac)).toMatchObject([
      { isCurrent: true, browser: "safari", system: "mac", isInstalled: false },
      {
        isCurrent: false,
        browser: "safari",
        system: "iphone",
        isInstalled: true,
      },
    ]);
  });

  it("are disconnected one by one: that one is told to empty itself, each time", async () => {
    const mac = await signIn();
    const phone = await signIn();
    const other = await signIn();
    const [target] = await listOf(phone);

    expect(await disconnect(mac, { id: target!.id })).toEqual({
      status: 200,
      body: { disconnected: [target!.id] },
    });
    for (let turn = 0; turn < 2; turn += 1) {
      const response = await devices.list(post({}, { cookie: phone }));
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: "unauthenticated",
        wipe: true,
      });
    }
    expect(await stateOf(mac)).toBe("open");
    expect(await stateOf(other)).toBe("open");
    expect(await listOf(mac)).toHaveLength(2);
    // Already done: nothing more.
    expect((await disconnect(mac, { id: target!.id })).body).toEqual({
      disconnected: [],
    });
  });

  it("are all disconnected at once, but this one", async () => {
    const [mac, phone, other] = [
      await signIn(),
      await signIn(),
      await signIn(),
    ];
    const { body } = await disconnect(mac, { others: true });
    expect(body.disconnected).toHaveLength(2);
    expect(await stateOf(mac)).toBe("open");
    expect(await stateOf(phone)).toBe("wipe");
    expect(await stateOf(other)).toBe("wipe");
  });

  it("never end their own session from there", async () => {
    const mac = await signIn();
    const [current] = await listOf(mac);
    expect((await disconnect(mac, { id: current!.id })).body).toEqual({
      disconnected: [],
    });
    expect(await stateOf(mac)).toBe("open");
  });

  it("are told to empty themselves until the session would have expired", async () => {
    const mac = await signIn();
    const phone = await signIn();
    await disconnect(mac, { others: true });
    later(80 * DAY);
    // Old records are forgotten at each request for a code.
    await askForCode();
    expect(await stateOf(phone)).toBe("wipe");
    later(12 * DAY);
    await askForCode();
    expect(await stateOf(phone)).toBe("refused");
  });

  it("refuse a call without session, or that does not say which device", async () => {
    const mac = await signIn();
    expect((await disconnect("", { others: true })).status).toBe(401);
    for (const body of [
      {},
      { id: "x" },
      { others: false },
      { id: "44444444-4444-4444-8444-444444444444", others: true },
    ]) {
      expect((await disconnect(mac, body)).status).toBe(400);
    }
  });

  it("answer that they are unavailable when the database fails, never a refusal", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = createDeviceRoutes({
      guard: async () => {
        throw new Error("connection lost");
      },
    });
    expect((await failing.list(post({}))).status).toBe(503);
  });
});

describe("what the routes refuse", () => {
  it("a request of another site, without touching the session", async () => {
    const cookie = await signIn();
    const foreign = { cookie, headers: { origin: "https://other.example" } };
    for (const route of [
      auth.request,
      auth.verify,
      auth.signOut,
      devices.list,
      devices.disconnect,
    ]) {
      expect((await route(post({ others: true }, foreign))).status).toBe(403);
    }
    expect(await stateOf(cookie)).toBe("open");
  });

  it("a body that is not what they take", async () => {
    expect((await auth.request(post({}))).status).toBe(400);
    const response = await auth.request(post({ email: "camille" }));
    expect(await response.json()).toEqual({ error: "invalid_email" });
    expect((await auth.verify(post({ code: "123456" }))).status).toBe(400);
  });

  it("everything while the environment is incomplete, naming variables only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const incomplete = createAuthRoutes({
      readConfig: () =>
        readAuthConfig({ AUTH_EMAIL: "camille", AUTH_SECRET: "short" }),
    });
    const response = await incomplete.request(post({ email: CAMILLE }));
    expect(response.status).toBe(503);
    expect(log.mock.calls.flat().join()).toContain("AUTH_EMAIL");
    expect(log.mock.calls.flat().join()).not.toMatch(/camille|short/);
  });
});

describe("the emails", () => {
  it("leave after the answer, and a failure tells the log its reason only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const error of [
      new MailError("Resend answered 422"),
      new Error(CAMILLE),
    ]) {
      send = () => Promise.reject(error);
      later(2 * MINUTE);
      expect((await auth.request(post({ email: CAMILLE }))).status).toBe(200);
      expect(deferred).toHaveLength(1);
      await runDeferred();
    }
    expect(log.mock.calls.flat()).toEqual([
      "Sign-in: The sign-in email could not be sent: Resend answered 422",
      "Sign-in: the email could not be sent (Error)",
    ]);
  });

  it("tell of a new sign-in, and of nothing else", async () => {
    const { challengeId, code } = await askForCode();
    await auth.verify(post({ challengeId, code: wrong(code) }));
    expect(deferred).toEqual([]);
    await auth.verify(post({ challengeId, code }, { userAgent: IPHONE }));
    await runDeferred();
    expect(outbox).toHaveLength(2);
    expect(outbox[1]).toMatchObject({
      to: CAMILLE,
      subject: "Nouvelle connexion à Todo",
      text: expect.stringContaining("Safari sur iPhone"),
    });
  });
});

it("asks a device to empty itself only once its session is over", async () => {
  await signIn();
  await expect(
    database.client.query("update auth_sessions set wipe_requested = true"),
  ).rejects.toMatchObject({ code: "23514" });
});

/** Another connection, in the schema of the tests. */
async function openSecondConnection() {
  const { connect } = await import("@/db/connection");
  const { rows } = await database.client.query("select current_schema() as s");
  const client = await connect();
  await client.query(`set search_path to ${rows[0].s}`);
  return client;
}
