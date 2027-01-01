import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  clearFilters,
  hidingFilters,
  isSpaceShown,
  isTodoShown,
  NO_FILTER,
  readFilters,
  setSpaceFilter,
  showEveryPriority,
  togglePriorityFilter,
  useFilters,
  type Filters,
} from "./filters";
import { PRIORITIES, type Priority, type Space } from "./model/schema";

const filters = () => renderHook(() => useFilters()).result;
const PRIORITY_KEY = "todo.priority-filter";

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  act(clearFilters);
});

it("shows everything until something is chosen, then remembers it", () => {
  const shown = filters();
  expect(shown.current).toEqual(NO_FILTER);
  act(() => setSpaceFilter("perso"));
  act(() => togglePriorityFilter("P1"));
  act(() => togglePriorityFilter("P0"));
  const chosen = { space: "perso", priorities: ["P0", "P1"] };
  expect(shown.current).toEqual(chosen);
  // As a page opened later reads it.
  expect(filters().current).toEqual(chosen);
  expect(window.localStorage.getItem(PRIORITY_KEY)).toBe("P0,P1");
});

it("comes back to « Tout » with the last priority taken off", () => {
  togglePriorityFilter("P0");
  togglePriorityFilter("P2");
  togglePriorityFilter("P0");
  expect(readFilters().priorities).toEqual(["P2"]);
  togglePriorityFilter("P2");
  expect(readFilters().priorities).toEqual([]);
});

it("keeps the three priorities, which are not « Tout »", () => {
  for (const priority of PRIORITIES) togglePriorityFilter(priority);
  expect(readFilters().priorities).toEqual(["P0", "P1", "P2"]);
  showEveryPriority();
  expect(readFilters().priorities).toEqual([]);
});

it("clears one filter without the other, or both at once", () => {
  setSpaceFilter("pro");
  togglePriorityFilter("P0");
  showEveryPriority();
  expect(readFilters()).toEqual({ space: "pro", priorities: [] });
  togglePriorityFilter("P0");
  setSpaceFilter("all");
  expect(readFilters()).toEqual({ space: "all", priorities: ["P0"] });
  setSpaceFilter("pro");
  clearFilters();
  expect(readFilters()).toEqual(NO_FILTER);
});

it("follows the choice made in another tab", () => {
  const shown = filters();
  act(() => {
    window.localStorage.setItem("todo.space-filter", "pro");
    window.localStorage.setItem(PRIORITY_KEY, "P0,P2");
    window.dispatchEvent(new StorageEvent("storage"));
  });
  expect(shown.current).toEqual({ space: "pro", priorities: ["P0", "P2"] });
});

it("keeps the space chosen before there was a priority filter", () => {
  window.localStorage.setItem("todo.space-filter", "pro");
  expect(filters().current).toEqual({ space: "pro", priorities: [] });
});

it.each(["P3", "P0,P3", "P0,P0", "p0", '["P0"]', "null", ""])(
  "goes back to « Tout » for a priority it cannot read: %j",
  (stored) => {
    window.localStorage.setItem("todo.space-filter", "famille");
    window.localStorage.setItem(PRIORITY_KEY, stored);
    expect(filters().current).toEqual(NO_FILTER);
  },
);

it("still filters when the browser refuses the storage", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Refused", "SecurityError");
  });
  const shown = filters();
  act(() => setSpaceFilter("pro"));
  act(() => togglePriorityFilter("P1"));
  expect(shown.current).toEqual({ space: "pro", priorities: ["P1"] });
  vi.restoreAllMocks();
  act(clearFilters);
  expect(shown.current).toEqual(NO_FILTER);
});

const todo = (space: Space | null, priority: Priority | null) => ({
  space,
  todo: { priority },
});
const only = (...priorities: Priority[]): Filters => ({
  space: "all",
  priorities,
});

it("lets a todo through by its space", () => {
  const pro: Filters = { space: "pro", priorities: [] };
  expect(isTodoShown(pro, todo("pro", null))).toBe(true);
  expect(isTodoShown(pro, todo("perso", "P0"))).toBe(false);
  // Its project has not reached this device yet.
  expect(isTodoShown(pro, todo(null, null))).toBe(false);
  expect(isTodoShown(NO_FILTER, todo(null, null))).toBe(true);
  expect(isSpaceShown(pro, "perso")).toBe(false);
});

it("lets a todo through by its priority", () => {
  expect(isTodoShown(NO_FILTER, todo("pro", null))).toBe(true);
  expect(isTodoShown(only("P0", "P1"), todo("pro", "P1"))).toBe(true);
  expect(isTodoShown(only("P0", "P1"), todo("pro", "P2"))).toBe(false);
  for (const priority of PRIORITIES) {
    expect(isTodoShown(only(...PRIORITIES), todo("pro", priority))).toBe(true);
  }
  expect(isTodoShown(only(...PRIORITIES), todo("pro", null))).toBe(false);
});

it("says which of the two filters hide a todo", () => {
  const both: Filters = { space: "pro", priorities: ["P0"] };
  expect(hidingFilters(both, todo("pro", "P0"))).toEqual([]);
  expect(hidingFilters(both, todo("perso", "P0"))).toEqual(["space"]);
  expect(hidingFilters(both, todo("pro", "P1"))).toEqual(["priorities"]);
  expect(hidingFilters(both, todo("perso", null))).toEqual([
    "space",
    "priorities",
  ]);
});
