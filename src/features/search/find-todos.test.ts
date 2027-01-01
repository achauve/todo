import { expect, it } from "vitest";

import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";

import { findTodos, indexTodos } from "./find-todos";

const find = (query: string, ...rows: Partial<Todo>[]) =>
  findTodos(
    indexTodos(
      rows.map((row) => ({
        todo: sampleTodo(row),
        space: "pro",
        project: null,
      })),
    ),
    query,
    new Set(),
  );
const titles = (results: { item: { todo: Todo } }[]) =>
  results.map(({ item }) => item.todo.title);

it("asks for every word, in the title or in the note", () => {
  const { open } = find(
    "réunion budget",
    { title: "Budget de la reunion" },
    { title: "Réunion", note: `Parler ${"et ".repeat(20)}du budget` },
    { title: "Réunion" },
  );
  expect(titles(open)).toEqual(["Budget de la reunion", "Réunion"]);
  expect(open[0]!.found.excerpt).toBeNull();
  expect(open[1]!.found.excerpt?.text).toMatch(/^Parler et .* du budget$/);
});

it("orders what is to do by date and what is done by its end", () => {
  const { open, done } = find(
    "x",
    { title: "x sans date" },
    { title: "Note", note: "x", plannedOn: "2027-01-01" },
    { title: "x échéance", plannedOn: "2027-03-01", dueOn: "2027-01-20" },
    { title: "x prévu", plannedOn: "2027-01-22", status: "waiting" },
    { title: "x ancien", status: "done", statusAt: "2026-12-01T10:00:00.000Z" },
    { title: "x récent", status: "done", statusAt: "2027-01-01T10:00:00.000Z" },
  );
  expect(titles(open)).toEqual([
    "x échéance",
    "x prévu",
    "x sans date",
    "Note",
  ]);
  expect(titles(done)).toEqual(["x récent", "x ancien"]);
});

it("cuts a long note between two words, around the one found", () => {
  const { open } = find("carrelage", {
    title: "Un",
    note: `${"mot ".repeat(50)}\n\ncarrelage ${"suite ".repeat(50)}`,
  });
  const { text, ranges } = open[0]!.found.excerpt!;
  expect(text).toMatch(/^… mot (mot )+carrelage (suite )+…$/);
  expect(text.length).toBeLessThan(170);
  expect(ranges.map(({ start, end }) => text.slice(start, end))).toEqual([
    "carrelage",
  ]);
});

it("finds nothing without a word", () => {
  expect(find("  ", { title: "Un" })).toEqual({ open: [], done: [] });
});

it("finds and shows a note without the signs of its Markdown", () => {
  const { open } = find("budget", {
    title: "Comité",
    note: "- [ ] Le **bud**get\n- Fin",
  });
  expect(open[0]!.found.excerpt).toEqual({
    text: "Le budget Fin",
    ranges: [{ start: 3, end: 9 }],
  });
});
