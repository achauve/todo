// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  DatabaseUrlError,
  isConnectionLost,
  requireDatabaseUrl,
  requireDirectDatabaseUrl,
  withStrictSsl,
} from "./connection";

// Fake values only: example.test is reserved and never resolves.
const DIRECT =
  "postgres://app:fake-password@ep-fake-1.example.test/todo?sslmode=require";
const POOLED = DIRECT.replace("ep-fake-1", "ep-fake-1-pooler");
const STRICT = DIRECT.replace("require", "verify-full");
const LOCAL = "postgres://postgres@localhost:5432/todo";

describe("withStrictSsl", () => {
  it.each(["prefer", "require", "verify-ca"])(
    "writes verify-full in place of %s, and nothing else",
    (mode) => {
      expect(
        withStrictSsl(
          `postgres://a:p%3Fw@h.test/todo?x=1&sslmode=${mode}&channel_binding=require`,
        ),
      ).toBe(
        "postgres://a:p%3Fw@h.test/todo?x=1&sslmode=verify-full&channel_binding=require",
      );
    },
  );

  it.each([
    LOCAL,
    STRICT,
    DIRECT.replace("require", "disable"),
    `${DIRECT}&uselibpqcompat=true`,
    `${DIRECT}&uselibpqcompa%74=true`,
    "/tmp todo",
  ])("leaves %s as it is", (url) => {
    expect(withStrictSsl(url)).toBe(url);
  });
});

it("requireDatabaseUrl gives the strict address to the application", () => {
  expect(requireDatabaseUrl({ DATABASE_URL: DIRECT })).toBe(STRICT);
});

describe("requireDirectDatabaseUrl", () => {
  it("prefers the address without the pooler", () => {
    expect(
      requireDirectDatabaseUrl({
        DATABASE_URL: POOLED,
        DATABASE_URL_UNPOOLED: DIRECT,
      }),
    ).toBe(STRICT);
  });

  it.each([LOCAL, "postgres://a@127.0.0.1/todo", "postgres:///todo?host=/tmp"])(
    "takes DATABASE_URL on this machine, without encryption: %s",
    (url) => {
      expect(
        requireDirectDatabaseUrl({
          DATABASE_URL: url,
          DATABASE_URL_UNPOOLED: "",
        }),
      ).toBe(url);
    },
  );

  it.each([
    ["a pooled address", { DATABASE_URL: POOLED }],
    [
      "a pooled address given as the direct one",
      { DATABASE_URL: LOCAL, DATABASE_URL_UNPOOLED: POOLED },
    ],
    ["no encryption", { DATABASE_URL: DIRECT.split("?")[0] }],
    [
      "a server that is not checked",
      { DATABASE_URL: DIRECT.replace("require", "no-verify") },
    ],
    [
      "a remote host hidden in a parameter",
      { DATABASE_URL: `${LOCAL}?host=ep-fake-1.example.test` },
    ],
    [
      "a remote host given by PGHOST",
      { DATABASE_URL: "postgres:///todo", PGHOST: "ep-fake-1.example.test" },
    ],
    ["no address", {}],
  ])("refuses %s, without quoting it", (_name, env) => {
    let refusal: unknown;
    try {
      requireDirectDatabaseUrl(env);
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toBeInstanceOf(DatabaseUrlError);
    expect((refusal as Error).message).toMatch(/^DATABASE_URL/);
    expect((refusal as Error).message).not.toMatch(/fake|example\.test/);
  });
});

it("isConnectionLost tells a cut from another failure", () => {
  const failure = (code: string) => Object.assign(new Error("x"), { code });
  expect(isConnectionLost(failure("57P01"))).toBe(true);
  expect(isConnectionLost(failure("ECONNRESET"))).toBe(true);
  expect(
    isConnectionLost(new Error("Connection terminated unexpectedly")),
  ).toBe(true);
  expect(isConnectionLost(failure("23505"))).toBe(false);
  expect(isConnectionLost("57P01")).toBe(false);
});
