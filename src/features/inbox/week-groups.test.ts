import { expect, it } from "vitest";

import type { PlacedTodo } from "@/lib/local-db/reads";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { groupByWeek } from "./week-groups";

/** A Thursday. */
const TODAY = "2027-01-14";

const noted = (
  title: string,
  day: number,
  changes: Partial<Todo> = {},
): PlacedTodo => ({
  todo: sampleTodo({
    title,
    notedAt: new Date(2027, 0, day, 0, 5).toISOString(),
    ...changes,
  }),
  space: "pro",
  project: null,
});
const read = (todos: PlacedTodo[], held: string[] = [], today = TODAY) =>
  groupByWeek(todos, today, new Set(held)).map(({ title, items }) => [
    title,
    ...items.map(({ todo }) => todo.title),
  ]);

it("groups by the week of the note, the last one first", () => {
  expect(
    read([
      noted("dimanche 3", 3),
      noted("lundi 11", 11),
      noted("dimanche 10", 10),
      noted("jeudi 14", 14),
      noted("lundi 4", 4),
      noted("décembre", -3),
    ]),
  ).toEqual([
    ["Cette semaine", "jeudi 14", "lundi 11"],
    ["La semaine dernière", "dimanche 10", "lundi 4"],
    ["Plus ancien", "dimanche 3", "décembre"],
  ]);
});

it("starts the week again on Monday", () => {
  expect(read([noted("dimanche", 17)], [], "2027-01-18")).toEqual([
    ["La semaine dernière", "dimanche"],
  ]);
});

it("shows a done todo only while it was just ticked", () => {
  const done = noted("Fait", 14, { status: "done" });
  expect(read([done])).toEqual([]);
  expect(read([done], [done.todo.id])).toEqual([["Cette semaine", "Fait"]]);
});

it("puts the priorities first in each week, a todo just ticked included", () => {
  const ticked = noted("P1 ticked", 12, { priority: "P1", status: "done" });
  expect(
    read(
      [
        noted("last noted", 14),
        noted("P2", 13, { priority: "P2" }),
        ticked,
        noted("P1", 13, { priority: "P1" }),
        noted("P0 of last week", 5, { priority: "P0" }),
      ],
      [ticked.todo.id],
    ),
  ).toEqual([
    ["Cette semaine", "P1", "P1 ticked", "P2", "last noted"],
    ["La semaine dernière", "P0 of last week"],
  ]);
});
