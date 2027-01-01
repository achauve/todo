// @vitest-environment node
import { describe, expect, it } from "vitest";

import { checkProductionEnvironment } from "./production-env";

// Fake values only: example.test is reserved and never resolves.
const POOLED =
  "postgres://app:fake-password@ep-fake-1-pooler.example.test/todo?sslmode=require";
const DIRECT =
  "postgres://app:fake-password@ep-fake-1.example.test/todo?sslmode=require";

const COMPLETE = {
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  AUTH_EMAIL: "camille@example.test",
  AUTH_SECRET: "f7Qm2xV9sLk4Tz0RbYc8NwJ1hGdP6uEoXa3iKvS5rBM=",
  RESEND_API_KEY: "re_fake_key",
  AUTH_MAIL_FROM: "Todo <connexion@mail.example.test>",
  DATABASE_URL: POOLED,
  DATABASE_URL_UNPOOLED: DIRECT,
};

const check = (changes: Record<string, string | undefined> = {}) =>
  checkProductionEnvironment({ ...COMPLETE, ...changes });

describe("checkProductionEnvironment", () => {
  it("accepts a complete environment, with the addresses as Neon gives them", () => {
    expect(check()).toEqual({ problems: [], warnings: [] });
    expect(
      check({
        AUTH_MAIL_FROM: "connexion@mail.example.test",
        AUTH_MAIL_TRANSPORT: "resend",
        DATABASE_URL: `${POOLED}&channel_binding=require`,
        // Not every deployment comes from Git.
        VERCEL_GIT_COMMIT_REF: undefined,
      }),
    ).toEqual({ problems: [], warnings: [] });
  });

  it.each([
    "AUTH_EMAIL",
    "AUTH_SECRET",
    "RESEND_API_KEY",
    "AUTH_MAIL_FROM",
    "DATABASE_URL",
    "DATABASE_URL_UNPOOLED",
  ])("refuses an environment without %s", (name) => {
    for (const value of [undefined, ""]) {
      expect(check({ [name]: value }).problems).toEqual([`${name} is missing`]);
    }
  });

  it.each([
    ["AUTH_EMAIL", "camille@example.test, alex@example.test"],
    ["AUTH_SECRET", "too-short"],
    ["AUTH_SECRET", "a".repeat(40)],
    ["AUTH_SECRET", "Change-me-9".repeat(4)],
    ["AUTH_SECRET", "abcdefghijklmnopqrstuvwxyz0123456789"],
    ["AUTH_MAIL_FROM", "no address here"],
    ["AUTH_MAIL_TRANSPORT", "smtp"],
    ["DATABASE_URL", "not a url"],
    ["DATABASE_URL", "https://example.test/todo"],
    ["DATABASE_URL", "postgres://postgres@localhost:5432/todo"],
    ["DATABASE_URL", POOLED.replace("sslmode=require", "")],
    ["DATABASE_URL", POOLED.replace("require", "disable")],
    ["DATABASE_URL_UNPOOLED", DIRECT.replace("require", "no-verify")],
    ["DATABASE_URL_UNPOOLED", `${DIRECT}&uselibpqcompat=true`],
    ["DATABASE_URL_UNPOOLED", POOLED],
  ])("refuses %s=%s, without quoting it", (name, value) => {
    const { problems } = check({ [name]: value });
    expect(problems).toEqual([expect.stringContaining(name)]);
    expect(problems[0]).not.toContain(value);
    expect(problems[0]).not.toContain("fake");
  });

  it("refuses emails kept on the server, even with a local APP_URL", () => {
    for (const APP_URL of [undefined, "http://localhost:3000"]) {
      const { problems } = check({ AUTH_MAIL_TRANSPORT: "capture", APP_URL });
      expect(problems).toEqual([
        expect.stringContaining("AUTH_MAIL_TRANSPORT=capture is refused"),
      ]);
    }
  });

  it("refuses two addresses of different databases", () => {
    for (const other of [
      DIRECT.replace("ep-fake-1", "ep-fake-2"),
      DIRECT.replace("/todo", "/other"),
    ]) {
      expect(check({ DATABASE_URL_UNPOOLED: other }).problems).toEqual([
        "DATABASE_URL and DATABASE_URL_UNPOOLED point at different databases",
      ]);
    }
  });

  it("refuses another branch than main", () => {
    expect(check({ VERCEL_GIT_COMMIT_REF: "feature" }).problems).toEqual([
      "only the branch main is deployed to production",
    ]);
  });

  it("warns about what works but should change", () => {
    const { problems, warnings } = check({
      DATABASE_URL: DIRECT,
      APP_URL: "https://todo.example.test",
    });
    expect(problems).toEqual([]);
    expect(warnings).toEqual([
      expect.stringContaining("DATABASE_URL does not point at the pooled"),
      "APP_URL is of no use in production: delete it",
    ]);
  });

  it("warns of what keeps errors or source maps from Sentry, and stops nothing", () => {
    const sentry = {
      NEXT_PUBLIC_SENTRY_DSN: "https://key@o0.ingest.example.test/1",
      SENTRY_ORG: "example-organisation",
      SENTRY_PROJECT: "example-project",
      SENTRY_AUTH_TOKEN: "sntrys_fake_token",
    };
    expect(check(sentry)).toEqual({ problems: [], warnings: [] });
    expect(
      check({ NEXT_PUBLIC_SENTRY_DSN: sentry.NEXT_PUBLIC_SENTRY_DSN }),
    ).toEqual({ problems: [], warnings: [] });

    const wrong = check({ ...sentry, NEXT_PUBLIC_SENTRY_DSN: "sntrys_wrong" });
    expect(wrong.problems).toEqual([]);
    expect(wrong.warnings).toEqual([
      expect.stringContaining("NEXT_PUBLIC_SENTRY_DSN"),
    ]);
    expect(wrong.warnings[0]).not.toContain("sntrys_wrong");

    const partial = check({ ...sentry, SENTRY_ORG: "" });
    expect(partial.problems).toEqual([]);
    expect(partial.warnings).toEqual([expect.stringContaining("SENTRY_ORG")]);
  });
});
