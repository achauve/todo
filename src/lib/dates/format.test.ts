import { expect, it } from "vitest";

import { formatLongDay, formatMonth, formatShortDay } from "./format";

const TODAY = "2027-01-14";

it.each([
  ["2027-01-15", "ven. 15", "vendredi 15 janvier"],
  ["2027-01-01", "ven. 1er", "vendredi 1er janvier"],
  ["2027-02-05", "ven. 5 févr.", "vendredi 5 février"],
  ["2026-12-31", "jeu. 31 déc. 2026", "jeudi 31 décembre 2026"],
  ["2028-01-15", "sam. 15 janv. 2028", "samedi 15 janvier 2028"],
])("writes %s", (date, short, long) => {
  expect(formatShortDay(date, TODAY)).toBe(short);
  expect(formatLongDay(date, TODAY)).toBe(long);
});

it("writes a month", () => {
  expect(formatMonth("2027-02-05")).toBe("février 2027");
});
