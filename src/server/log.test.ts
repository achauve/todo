import { afterEach, expect, it, vi } from "vitest";

import { logFailure } from "./log";

afterEach(() => vi.restoreAllMocks());

it("logs the name and the code of an error, never its message", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const secret = "camille@example.test";

  logFailure("Test", Object.assign(new TypeError(secret), { code: "23505" }));
  logFailure("Test", new Error(secret));
  logFailure("Test", secret);

  expect(log.mock.calls).toEqual([
    ["Test (TypeError 23505)"],
    ["Test (Error)"],
    ["Test (string)"],
  ]);
});
