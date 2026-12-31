import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { localToday, useToday } from "./use-today";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 23, 59, 50) });
});
afterEach(() => {
  vi.useRealTimers();
});

it("is the day of the device, whatever the time zone", () => {
  expect(localToday(new Date(2027, 0, 4, 0, 1))).toBe("2027-01-04");
  expect(localToday(new Date(2027, 0, 4, 23, 59))).toBe("2027-01-04");
});

it("changes after midnight", () => {
  const { result } = renderHook(() => useToday());
  expect(result.current).toBe("2026-12-31");
  act(() => vi.advanceTimersByTime(30_000));
  expect(result.current).toBe("2027-01-01");
});

it("changes at once when the application comes back", () => {
  const { result } = renderHook(() => useToday());
  vi.setSystemTime(new Date(2027, 0, 4, 8));
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(result.current).toBe("2027-01-04");
});
