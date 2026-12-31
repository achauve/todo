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
  [1, "2027-01-15", "Reporté à demain, ven. 15"],
  [3, "2027-01-15", "3 todos reportés à demain, ven. 15"],
  [1, "2027-01-18", "Reporté au lun. 18"],
  [1, TODAY, "Reporté à aujourd’hui"],
  [1, null, "Date retirée"],
  [2, null, "Date retirée de 2 todos"],
])("says that %i went to %s", (count, date, text) => {
  expect(postponedText(count, date, TODAY)).toBe(text);
});
