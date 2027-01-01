import { expect, it, vi } from "vitest";

import { watchConsole } from "./watch-console";

const fakeConsole = () => ({
  log: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

it("hands over each call, cleaned, and still writes it whole", () => {
  const target = fakeConsole();
  const { error } = target;
  const send = vi.fn();
  const stop = watchConsole(send, target);
  target.error("The gesture was not written", "Rapport annuel");
  target.log("Ready");
  expect(error).toHaveBeenCalledWith(
    "The gesture was not written",
    "Rapport annuel",
  );
  expect(send.mock.calls).toEqual([
    ["error", "The gesture was not written [string]"],
    ["info", "Ready"],
  ]);
  stop();
  expect(target.error).toBe(error);
});

it("writes even when the log cannot be sent", () => {
  const target = fakeConsole();
  const { warn } = target;
  watchConsole(() => {
    throw new Error("Blocked");
  }, target);
  target.warn("Slow");
  expect(warn).toHaveBeenCalledWith("Slow");
});
