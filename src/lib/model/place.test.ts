import { expect, it } from "vitest";

import { placeOf } from "./place";
import { sampleProject, sampleTodo } from "./samples";
import type { Project } from "./schema";

const byId = (...projects: Project[]) =>
  new Map(projects.map((project) => [project.id, project]));

it("reads the space of a todo without project on the todo", () => {
  expect(placeOf(sampleTodo({ space: "pro" }), byId())).toEqual({
    space: "pro",
    project: null,
  });
});

it("reads the space of a todo in a project on the project, even once it moved", () => {
  const project = sampleProject({ space: "perso" });
  const todo = sampleTodo({ space: null, projectId: project.id });
  expect(placeOf(todo, byId(project))).toEqual({ space: "perso", project });

  const moved: Project = { ...project, space: "pro" };
  expect(placeOf(todo, byId(moved))).toEqual({ space: "pro", project: moved });
});

it("keeps the todo of a deleted project in its space, without project", () => {
  const project = sampleProject({
    space: "perso",
    deletedAt: "2026-12-31T18:42:00.000Z",
  });
  const todo = sampleTodo({ space: null, projectId: project.id });
  expect(placeOf(todo, byId(project))).toEqual({
    space: "perso",
    project: null,
  });
});

it("does not guess the space of a project the device does not have", () => {
  const todo = sampleTodo({
    space: null,
    projectId: "11111111-1111-4111-8111-111111111111",
  });
  expect(placeOf(todo, byId())).toEqual({ space: null, project: null });
});
