import { expect, it } from "vitest";

import { addDays, addMonths, civilDate, weekdayOf } from "./civil-date";

it("builds a civil date only for a day that exists", () => {
  expect(civilDate(2026, 3, 5)).toBe("2026-03-05");
  expect(civilDate(2028, 2, 29)).toBe("2028-02-29");
  expect(civilDate(2026, 2, 29)).toBeNull();
  expect(civilDate(2026, 4, 31)).toBeNull();
  expect(civilDate(2026, 13, 1)).toBeNull();
  expect(civilDate(2026, 1, 0)).toBeNull();
});

it("adds days across months, years and clock changes", () => {
  expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
});

it("adds months, stopping at the end of a shorter one", () => {
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
  expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  expect(addMonths("2026-03-12", 12)).toBe("2027-03-12");
});

it("numbers the days of the week from Monday to Sunday", () => {
  expect(weekdayOf("2026-03-16")).toBe(1);
  expect(weekdayOf("2026-03-22")).toBe(7);
});
