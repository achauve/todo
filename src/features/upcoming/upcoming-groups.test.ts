import { expect, it } from "vitest";

import type { PlacedTodo } from "@/lib/local-db/reads";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { groupUpcoming } from "./upcoming-groups";

/** A Thursday. */
const TODAY = "2027-01-14";

const todo = (
  title: string,
  plannedOn: string | null,
  dueOn: string | null = null,
  changes: Partial<Todo> = {},
): PlacedTodo => ({
  todo: sampleTodo({ title, plannedOn, dueOn, ...changes }),
  space: "pro",
  project: null,
});
const read = (todos: PlacedTodo[], today = TODAY, held: string[] = []) =>
  groupUpcoming(todos, today, new Set(held)).map(({ title, items }) => [
    title,
    ...items.map((item) => item.todo.title),
  ]);

it("shows a todo at its day, and again when it is due", () => {
  expect(
    read([
      todo("late", "2027-01-11", "2027-01-15"),
      todo("budget", "2027-01-22", "2027-01-26"),
      todo("Paul", "2027-01-15"),
      todo("same day", "2027-01-16", "2027-01-16"),
      todo("today", TODAY),
      todo("books", null, "2027-01-22"),
    ]),
  ).toEqual([
    ["Demain, vendredi 15 janvier", "Paul", "late"],
    ["Samedi 16 janvier", "same day"],
    ["Vendredi 22 janvier", "budget", "books"],
    ["Mardi 26 janvier", "budget"],
  ]);
});

it("groups by month after two weeks, each todo once, with another year", () => {
  expect(
    read([
      todo("last day", "2027-01-28"),
      todo("after it", "2027-01-29"),
      todo("review", "2027-02-08", "2027-02-12"),
      todo("invitations", "2027-02-02"),
      todo("both months", "2027-02-20", "2027-03-01"),
      todo("passport", "2028-03-12"),
    ]),
  ).toEqual([
    ["Jeudi 28 janvier", "last day"],
    ["Plus tard en janvier", "after it"],
    ["Février", "invitations", "review", "both months"],
    ["Mars", "both months"],
    ["Mars 2028", "passport"],
  ]);
  expect(read([todo("end", "2027-02-20")], "2027-01-25")).toEqual([
    ["Plus tard en février", "end"],
  ]);
});

it("shows a done todo only while it was just ticked", () => {
  const done = todo("done", "2027-01-15", null, { status: "done" });
  expect(read([done])).toEqual([]);
  expect(read([done], TODAY, [done.todo.id])).toHaveLength(1);
});

it("puts the priorities first in each day and each month", () => {
  const ticked = todo("P1 ticked", "2027-01-15", null, {
    priority: "P1",
    status: "done",
  });
  expect(
    read(
      [
        todo("planned", "2027-01-15"),
        todo("P2 due", null, "2027-01-15", { priority: "P2" }),
        ticked,
        todo("P0 the day after", "2027-01-16", null, { priority: "P0" }),
        todo("early February", "2027-02-02"),
        todo("P0 late February", "2027-02-20", null, { priority: "P0" }),
      ],
      TODAY,
      [ticked.todo.id],
    ),
  ).toEqual([
    ["Demain, vendredi 15 janvier", "P1 ticked", "P2 due", "planned"],
    ["Samedi 16 janvier", "P0 the day after"],
    ["Février", "P0 late February", "early February"],
  ]);
});
