import { expect, it } from "vitest";

import { nextWeekOf, postponedText } from "./postpone";

const TODAY = "2027-01-14";

it.each([
  ["2027-01-14", "2027-01-18"],
  ["2027-01-17", "2027-01-18"],
  ["2027-01-18", "2027-01-25"],
])("from %s, next week is Monday %s", (today, monday) => {
  expect(nextWeekOf(today)).toBe(monday);
});

it.each([
  [["2027-01-13"], "2027-01-15", "Reporté à demain, ven. 15"],
  [["2027-01-13", null], "2027-01-15", "2 todos reportés à demain, ven. 15"],
  [["2027-01-13"], "2027-01-18", "Reporté au lun. 18"],
  [["2027-01-13"], TODAY, "Reporté à aujourd’hui"],
  [["2027-01-13"], null, "Date retirée"],
  [["2027-01-13", "2027-01-12"], null, "Date retirée de 2 todos"],
  [["2027-01-18"], "2027-01-15", "Prévu demain, ven. 15"],
  [["2027-01-18", null], TODAY, "2 todos prévus aujourd’hui"],
  [[null], TODAY, "Prévu aujourd’hui"],
  [[null], "2027-01-15", "Prévu demain, ven. 15"],
  [[null], "2027-01-18", "Prévu lun. 18"],
])("says that %j went to %s", (before, date, text) => {
  const todos = before.map((plannedOn) => ({ plannedOn }));
  expect(postponedText(todos, date, TODAY)).toBe(text);
});
