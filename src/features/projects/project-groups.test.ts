import { expect, it } from "vitest";

import type { PlacedTodo } from "@/lib/local-db/reads";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { groupProject } from "./project-groups";

const item = (title: string, changes: Partial<Todo> = {}): PlacedTodo => ({
  todo: sampleTodo({ title, ...changes }),
  space: "pro",
  project: null,
});
const titles = (items: PlacedTodo[]) => items.map(({ todo }) => todo.title);

it("puts the priorities first in each group, a todo just ticked included", () => {
  const ticked = item("P1 ticked", { priority: "P1", status: "done" });
  const { open, waiting } = groupProject(
    [
      item("planned", { plannedOn: "2027-01-05" }),
      item("P2 planned", { plannedOn: "2027-01-06", priority: "P2" }),
      ticked,
      item("P1 planned", { plannedOn: "2027-01-07", priority: "P1" }),
      item("P0", { priority: "P0" }),
      item("on hold first", {
        status: "waiting",
        statusAt: "2027-01-01T08:00:00.000Z",
      }),
      item("on hold P2", {
        status: "waiting",
        statusAt: "2027-01-02T08:00:00.000Z",
        priority: "P2",
      }),
    ],
    new Set([ticked.todo.id]),
  );
  expect(titles(open)).toEqual([
    "P0",
    "P1 planned",
    "P1 ticked",
    "P2 planned",
    "planned",
  ]);
  expect(titles(waiting)).toEqual(["on hold P2", "on hold first"]);
});

it("keeps the done ones by date, whatever their priority", () => {
  const { done } = groupProject(
    [
      item("first, P0", {
        status: "done",
        statusAt: "2027-01-01T08:00:00.000Z",
        priority: "P0",
      }),
      item("last", { status: "done", statusAt: "2027-01-02T08:00:00.000Z" }),
    ],
    new Set(),
  );
  expect(titles(done)).toEqual(["last", "first, P0"]);
});
