import { describe, expect, it } from "vitest";

import { emailSchema, verifyRequestSchema } from "./protocol";

const LONG = 300_000;
const CHALLENGE = "44444444-4444-4444-8444-444444444444";

describe("emailSchema", () => {
  it.each([
    "a@b.c",
    "camille.martin+todo@mail.example.test",
    "  camille@example.test\n",
    "é@exämple.test",
    `${"a".repeat(241)}@example.test`,
  ])("accepts %j", (address) => {
    expect(emailSchema.parse(address)).toBe(address.trim());
  });

  it.each([
    "",
    "camille",
    "@example.test",
    "camille@",
    "camille@example",
    "camille@.test",
    "camille@example.",
    "camille@home@example.test",
    "camille martin@example.test",
    "camille@example.test,alex@example.test",
    `${"a".repeat(242)}@example.test`,
  ])("refuses %j", (address) => {
    expect(emailSchema.safeParse(address).success).toBe(false);
  });

  it("refuses a text far too long on its length alone", () => {
    for (const text of ["a".repeat(LONG), `a@${"a.".repeat(LONG / 2)}@`]) {
      expect(
        emailSchema.safeParse(text).error?.issues.map(({ code }) => code),
      ).toEqual(["too_big"]);
    }
  });
});

describe("verifyRequestSchema", () => {
  it("accepts a challenge and six digits", () => {
    const body = { challengeId: CHALLENGE, code: "042913" };
    expect(verifyRequestSchema.parse(body)).toEqual(body);
  });

  it.each([
    { challengeId: CHALLENGE },
    { challengeId: CHALLENGE, code: "48291" },
    { challengeId: CHALLENGE, code: "4829133" },
    { challengeId: CHALLENGE, code: "48291a" },
    { challengeId: CHALLENGE, code: "48291\n" },
    { challengeId: CHALLENGE, code: 482913 },
    { challengeId: "x".repeat(36), code: "482913" },
    { challengeId: `${CHALLENGE}4`, code: "482913" },
  ])("refuses %j", (body) => {
    expect(verifyRequestSchema.safeParse(body).success).toBe(false);
  });
});
