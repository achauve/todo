import { expect, it } from "vitest";

import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { countOpen, groupDay } from "./day-groups";

const TODAY = "2027-01-14";
const item = (title: string, changes: Partial<Todo> = {}) => ({
  todo: sampleTodo({ title, ...changes }),
  space: "pro" as const,
  project: null,
});
const titles = (items: { todo: Todo }[]) => items.map(({ todo }) => todo.title);
const NOBODY: ReadonlySet<string> = new Set();

it("puts late what has a date that is over, the oldest first", () => {
  const { late, today } = groupDay(
    [
      item("planned the 13th", { plannedOn: "2027-01-13" }),
      item("due the 10th", { plannedOn: TODAY, dueOn: "2027-01-10" }),
      item("planned the 11th", { plannedOn: "2027-01-11", dueOn: TODAY }),
      item("of the day", { plannedOn: TODAY }),
    ],
    TODAY,
    NOBODY,
  );
  expect(titles(late)).toEqual([
    "due the 10th",
    "planned the 11th",
    "planned the 13th",
  ]);
  expect(titles(today)).toEqual(["of the day"]);
});

it("sorts the day by due date, then in the order they were noted", () => {
  const { today } = groupDay(
    [
      item("second", { plannedOn: TODAY, notedAt: "2027-01-02T10:00:00.000Z" }),
      item("first", { plannedOn: TODAY, notedAt: "2027-01-02T09:00:00.000Z" }),
      item("due later", { plannedOn: TODAY, dueOn: "2027-01-20" }),
      item("due today", { dueOn: TODAY }),
    ],
    TODAY,
    NOBODY,
  );
  expect(titles(today)).toEqual(["due today", "due later", "first", "second"]);
});

it("keeps in its place, without counting it, a todo just ticked", () => {
  const held = item("held", { plannedOn: TODAY, status: "done" });
  const done = item("done", { plannedOn: TODAY, status: "done" });
  const open = item("open", { plannedOn: TODAY, dueOn: TODAY });
  const groups = groupDay([held, done, open], TODAY, new Set([held.todo.id]));
  expect(titles(groups.today)).toEqual(["open", "held"]);
  expect(titles(groups.done)).toEqual(["done"]);
  expect(countOpen(groups.today)).toBe(1);
});

it("puts the priorities first in each group, a todo just ticked included", () => {
  const ticked = item("P1 ticked", {
    plannedOn: TODAY,
    priority: "P1",
    status: "done",
  });
  const { late, today } = groupDay(
    [
      item("late", { plannedOn: "2027-01-11" }),
      item("late P2", { plannedOn: "2027-01-13", priority: "P2" }),
      item("due today", { dueOn: TODAY }),
      item("P2", { plannedOn: TODAY, priority: "P2" }),
      ticked,
      item("P1 due today", { dueOn: TODAY, priority: "P1" }),
      item("P0", { plannedOn: TODAY, priority: "P0" }),
    ],
    TODAY,
    new Set([ticked.todo.id]),
  );
  expect(titles(late)).toEqual(["late P2", "late"]);
  expect(titles(today)).toEqual([
    "P0",
    "P1 due today",
    "P1 ticked",
    "P2",
    "due today",
  ]);
});

it("keeps the done ones by date, whatever their priority", () => {
  const done = (title: string, hour: string, changes: Partial<Todo> = {}) =>
    item(title, {
      status: "done",
      statusAt: `2027-01-14T${hour}:00:00.000Z`,
      ...changes,
    });
  const groups = groupDay(
    [done("first, P0", "08", { priority: "P0" }), done("last", "10")],
    TODAY,
    NOBODY,
  );
  expect(titles(groups.done)).toEqual(["last", "first, P0"]);
});
