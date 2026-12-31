import { expect, it } from "vitest";

import { formatDay, formatMonth, relativeDay } from "./format";

const THURSDAY = "2027-01-14";

it.each([
  ["2027-01-15", "vendredi 15 janvier", "ven. 15 janvier", "ven. 15"],
  ["2027-02-01", "lundi 1er février", "lun. 1er février", "lun. 1er févr."],
  [
    "2028-01-14",
    "vendredi 14 janvier 2028",
    "ven. 14 janvier 2028",
    "ven. 14 janv. 2028",
  ],
])("writes %s, with its year when it is not this one", (date, ...expected) => {
  expect([
    formatDay(date, THURSDAY),
    formatDay(date, THURSDAY, "medium"),
    formatDay(date, THURSDAY, "compact"),
  ]).toEqual(expected);
});

it("names today and tomorrow, and no other day", () => {
  expect(relativeDay("2027-01-14", THURSDAY)).toBe("aujourd’hui");
  expect(relativeDay("2027-01-15", THURSDAY)).toBe("demain");
  expect(relativeDay("2027-01-13", THURSDAY)).toBeNull();
  expect(formatMonth("2027-08")).toBe("août 2027");
});
