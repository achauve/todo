// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  AuthConfigError,
  accountId,
  readAccount,
  readAuthConfig,
  servesPlainHttpHere,
} from "./config";

const SECRET = "test-secret-".padEnd(40, "x");
const EMAIL = "camille@example.test";

const LOCAL = { AUTH_EMAIL: EMAIL, AUTH_SECRET: SECRET };
const PRODUCTION = {
  ...LOCAL,
  NODE_ENV: "production",
  APP_URL: "https://todo.example.test",
  RESEND_API_KEY: "re_fake",
  AUTH_MAIL_FROM: "Todo <connexion@example.test>",
};

function problemsOf(
  env: Record<string, string | undefined>,
  read: (env: Record<string, string | undefined>) => unknown = readAuthConfig,
): string[] {
  try {
    read(env);
  } catch (error) {
    if (error instanceof AuthConfigError) return error.problems;
    throw error;
  }
  return [];
}

describe("the account", () => {
  it("is the one of the address, however it is written", () => {
    const { account } = readAuthConfig({
      ...LOCAL,
      AUTH_EMAIL: " Camille@Example.TEST ",
    });
    expect(account).toEqual({ id: accountId(EMAIL, SECRET), email: EMAIL });
    expect(account.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("changes with the address and with the secret", () => {
    const ids = [
      accountId(EMAIL, SECRET),
      accountId("alex@example.test", SECRET),
      accountId(EMAIL, `${SECRET}x`),
    ];
    expect(new Set(ids).size).toBe(3);
  });

  it.each([
    [undefined, "AUTH_EMAIL is missing"],
    ["  ", "AUTH_EMAIL is missing"],
    ["camille", "AUTH_EMAIL is not one email address"],
    [
      "camille@example.test,alex@example.test",
      "AUTH_EMAIL is not one email address",
    ],
  ])("is refused, without quoting it: %j", (AUTH_EMAIL, problem) => {
    for (const read of [readAuthConfig, readAccount]) {
      expect(problemsOf({ ...LOCAL, AUTH_EMAIL }, read)).toEqual([problem]);
    }
  });

  it("is read by the guard whatever is wrong with the emails", () => {
    const env = { ...PRODUCTION, RESEND_API_KEY: undefined };
    expect(readAccount(env).email).toBe(EMAIL);
    expect(problemsOf(env)).toEqual(["RESEND_API_KEY is missing"]);
  });
});

describe("the secret", () => {
  it("is required in production, and long enough everywhere", () => {
    expect(problemsOf({ ...PRODUCTION, AUTH_SECRET: "" })).toEqual([
      "AUTH_SECRET is missing",
    ]);
    expect(problemsOf({ ...LOCAL, AUTH_SECRET: "short" })).toEqual([
      "AUTH_SECRET must hold at least 32 characters",
    ]);
  });

  it("is drawn once per process in development", () => {
    const env = { AUTH_EMAIL: EMAIL };
    expect(readAuthConfig(env).secret).toHaveLength(43);
    expect(readAuthConfig(env)).toEqual(readAuthConfig(env));
  });
});

describe("how emails leave", () => {
  it("is a local folder by default outside production", () => {
    expect(readAuthConfig(LOCAL).transport).toEqual({
      kind: "capture",
      outbox: ".mail-outbox",
    });
  });

  it("is Resend by default in production, with a key and a sender", () => {
    expect(readAuthConfig(PRODUCTION).transport).toEqual({
      kind: "resend",
      apiKey: "re_fake",
      from: "Todo <connexion@example.test>",
    });
  });

  it("is a local folder in production only for this machine", () => {
    const env = { ...PRODUCTION, AUTH_MAIL_TRANSPORT: "capture" };
    const local = { ...env, APP_URL: "http://localhost:3000" };
    expect(problemsOf(local)).toEqual([]);
    for (const wrong of [
      env,
      { ...env, APP_URL: undefined },
      { ...local, VERCEL_ENV: "production" },
    ]) {
      expect(problemsOf(wrong)).toEqual([
        "AUTH_MAIL_TRANSPORT=capture is refused in production, but for an APP_URL on this machine",
      ]);
    }
  });

  it("is nothing else", () => {
    expect(problemsOf({ ...LOCAL, AUTH_MAIL_TRANSPORT: "smtp" })).toEqual([
      'AUTH_MAIL_TRANSPORT must be "resend" or "capture"',
    ]);
  });
});

it.each([
  ["http://localhost:3000", true],
  ["http://127.0.0.1:3000", true],
  ["https://localhost:3000", false],
  ["http://todo.example.test", false],
  ["not a URL", false],
  [undefined, false],
])("serves plain HTTP on this machine with %j: %s", (APP_URL, expected) => {
  expect(servesPlainHttpHere({ APP_URL })).toBe(expected);
  expect(servesPlainHttpHere({ APP_URL, VERCEL_ENV: "preview" })).toBe(false);
});
