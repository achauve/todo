import { expect, it } from "vitest";

import {
  formatDay,
  formatMonth,
  formatPastDay,
  formatSince,
  relativeDay,
} from "./format";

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
  expect(formatMonth("2027-08", THURSDAY)).toBe("août");
  expect(formatMonth("2028-08", THURSDAY)).toBe("août 2028");
});

it.each([
  ["2027-01-14", "aujourd’hui"],
  ["2027-01-13", "hier"],
  ["2027-01-12", "mar. 12"],
  ["2027-01-04", "lun. 4"],
  ["2027-01-03", "3 janv."],
  ["2026-12-29", "29 déc."],
  ["2026-01-15", "15 janv."],
  ["2026-01-14", "14 janv. 2026"],
])("writes %s as a day gone by: %s", (date, text) => {
  expect(formatPastDay(date, "2027-01-14")).toBe(text);
});

it("names the month of a day of last week when it has changed", () => {
  expect(formatPastDay("2026-12-30", "2027-01-06")).toBe("mer. 30 déc.");
});

it.each([
  ["2027-01-15", "aujourd’hui"],
  ["2027-01-14", "aujourd’hui"],
  ["2027-01-13", "1 jour"],
  ["2026-12-18", "27 jours"],
  ["2026-12-17", "4 semaines"],
  ["2026-11-15", "8 semaines"],
  ["2026-11-14", "2 mois"],
  ["2025-12-20", "12 mois"],
])("writes how long since %s: %s", (date, text) => {
  expect(formatSince(date, "2027-01-14")).toBe(text);
});

it("gives the year of a day of last year when asked", () => {
  const write = (date: string) =>
    formatPastDay(date, "2027-01-14", { hasYear: true });
  expect(write("2026-12-10")).toBe("10 déc. 2026");
  expect(write("2027-01-02")).toBe("2 janv.");
});
