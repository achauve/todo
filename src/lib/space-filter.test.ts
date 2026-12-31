import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { isInFilter, setSpaceFilter, useSpaceFilter } from "./space-filter";

const filter = () => renderHook(() => useSpaceFilter()).result;

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("shows both spaces until one is chosen, then remembers it", () => {
  const shown = filter();
  expect(shown.current).toBe("all");
  act(() => setSpaceFilter("perso"));
  expect(shown.current).toBe("perso");
  // As a page opened later reads it.
  expect(filter().current).toBe("perso");
});

it("follows the choice made in another tab", () => {
  const shown = filter();
  act(() => {
    window.localStorage.setItem("todo.space-filter", "pro");
    window.dispatchEvent(new StorageEvent("storage"));
  });
  expect(shown.current).toBe("pro");
});

it("ignores a value it does not know", () => {
  window.localStorage.setItem("todo.space-filter", "famille");
  expect(filter().current).toBe("all");
});

it("still filters when the browser refuses the storage", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Refused", "SecurityError");
  });
  const shown = filter();
  act(() => setSpaceFilter("pro"));
  expect(shown.current).toBe("pro");
  vi.restoreAllMocks();
  act(() => setSpaceFilter("all"));
  expect(shown.current).toBe("all");
});

it("lets a todo through by its space", () => {
  expect(isInFilter("pro", "pro")).toBe(true);
  expect(isInFilter("pro", "perso")).toBe(false);
  // Its project has not reached this device yet.
  expect(isInFilter("pro", null)).toBe(false);
  expect(isInFilter("all", null)).toBe(true);
});
