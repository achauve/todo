import { expect, it } from "vitest";

import { sampleProject, sampleTodo } from "@/lib/model/samples";

import { screenOf } from "./screen-of";

const TODAY = "2027-01-14";
const project = sampleProject({ name: "Travaux" });

it.each([
  ["Aujourd’hui", { plannedOn: "2027-02-01", dueOn: TODAY }, null],
  ["Aujourd’hui", { plannedOn: "2027-01-02" }, project],
  ["À venir", { dueOn: "2027-01-15" }, project],
  ["Travaux", {}, project],
  ["Boîte de réception", {}, null],
])("finds a todo in %s", (screen, dates, inProject) => {
  const item = { todo: sampleTodo(dates), space: "pro", project: inProject };
  expect(screenOf(item as Parameters<typeof screenOf>[0], TODAY)).toBe(screen);
});

it("does not name a project it does not know", () => {
  expect(
    screenOf({ todo: sampleTodo(), space: null, project: null }, TODAY),
  ).toBeNull();
});
