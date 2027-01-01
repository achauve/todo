import { afterEach, expect, it, vi } from "vitest";

import { logFailure, reportFailure } from "./log";
import { setFailureReporter } from "./observability/failure-report";

afterEach(() => {
  vi.restoreAllMocks();
  setFailureReporter();
});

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

it("hands the failure of a request over to Sentry, next to its line", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = new TypeError("camille@example.test");
  const reporter = vi.fn();
  setFailureReporter(reporter);

  reportFailure("Test", error, { route: "/api/test" });
  logFailure("Test", error);
  expect(reporter.mock.calls).toEqual([
    [{ what: "Test", error, route: "/api/test" }],
  ]);

  setFailureReporter(() => {
    throw new Error("Sentry failed");
  });
  expect(() => reportFailure("Test", error)).not.toThrow();
  expect(log.mock.calls).toEqual(Array(3).fill(["Test (TypeError)"]));
});
