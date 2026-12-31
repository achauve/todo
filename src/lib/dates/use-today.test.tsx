import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { localDay, useToday } from "./use-today";

const Show = () => <p>{useToday()}</p>;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 0, 14, 23, 59, 30) });
});
afterEach(() => vi.useRealTimers());

it("goes to the next day at midnight, and the one after", () => {
  render(<Show />);
  expect(screen.getByText("2027-01-14")).toBeVisible();
  act(() => vi.advanceTimersByTime(29_000));
  expect(screen.getByText("2027-01-14")).toBeVisible();
  act(() => vi.advanceTimersByTime(2_000));
  expect(screen.getByText("2027-01-15")).toBeVisible();
  act(() => vi.advanceTimersByTime(86_400_000));
  expect(screen.getByText("2027-01-16")).toBeVisible();
});

it("reads the day again when the application comes back", () => {
  render(<Show />);
  // The device slept: no timer ran.
  vi.setSystemTime(new Date(2027, 0, 17, 8));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(screen.getByText("2027-01-17")).toBeVisible();
});

it("gives the day where the device is", () => {
  expect(localDay(new Date(2027, 2, 1, 0, 5))).toBe("2027-03-01");
  expect(localDay(new Date(2027, 2, 1, 23, 55))).toBe("2027-03-01");
});
