import { expect, it } from "vitest";

import { sampleTodo } from "@/lib/model/samples";

import { groupDone, sortDone } from "./done-groups";

const titles = (today: string, ...days: string[]) =>
  groupDone(
    sortDone(
      days.map((day) => ({
        todo: sampleTodo({
          status: "done",
          statusAt: new Date(`${day}T12:00:00`).toISOString(),
        }),
        space: "pro",
        project: null,
      })),
    ),
    today,
  ).map(({ title, items }) => `${title} ${items.length}`);

it("groups the last seven days one by one, then the months", () => {
  expect(
    titles(
      "2027-01-14",
      "2026-12-24",
      "2027-01-14",
      "2027-01-15",
      "2027-01-13",
      "2027-01-08",
      "2027-01-07",
      "2027-01-04",
      "2026-12-10",
    ),
  ).toEqual([
    "Aujourd’hui 2",
    "Hier, mercredi 13 janvier 1",
    "Vendredi 8 janvier 1",
    "Plus tôt en janvier 2",
    "Décembre 2026 2",
  ]);
});

it("says « plus tôt » of the month that the last days begin in", () => {
  expect(titles("2027-03-03", "2027-02-26", "2027-02-10")).toEqual([
    "Vendredi 26 février 1",
    "Plus tôt en février 1",
  ]);
});
