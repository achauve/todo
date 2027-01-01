import { describe, expect, it } from "vitest";

import type { CaptureDraft } from "@/lib/local-db/capture-store";
import { sampleProject } from "@/lib/model/samples";
import type { Project } from "@/lib/model/schema";

import {
  chooseDate,
  chooseProject,
  chooseSpace,
  EMPTY_DRAFT,
  ignoreMatch,
  nextMonday,
  readDraft,
  type DraftContext,
} from "./read-draft";

const THURSDAY = "2027-01-14";
const FRIDAY = "2027-01-15";
const project = sampleProject({ space: "perso" });

const context = (changes: Partial<DraftContext> = {}): DraftContext => ({
  today: THURSDAY,
  startDate: THURSDAY,
  startSpace: "pro",
  startProjectId: null,
  projects: new Map([[project.id, project]]),
  ...changes,
});
const typed = (title: string, changes: Partial<CaptureDraft> = {}) => ({
  ...EMPTY_DRAFT,
  title,
  ...changes,
});
const read = (draft: CaptureDraft, changes?: Partial<DraftContext>) =>
  readDraft(draft, context(changes));

it("starts from the day and the space of the screen", () => {
  expect(read(typed("Appeler Paul"))).toMatchObject({
    title: "Appeler Paul",
    plannedOn: THURSDAY,
    dueOn: null,
    place: { space: "pro" },
  });
  expect(read(typed("Appeler Paul"), { startDate: null }).plannedOn).toBeNull();
});

it("goes to Monday for next week, on a Monday and on a Sunday too", () => {
  expect(nextMonday(THURSDAY)).toBe("2027-01-18");
  expect(nextMonday("2027-01-18")).toBe("2027-01-25");
  expect(nextMonday("2027-01-17")).toBe("2027-01-18");
});

describe("a date in the title", () => {
  const draft = typed("Appeler Paul demain");

  it("takes the place of the one of the screen, then gives it back", () => {
    const first = read(draft);
    expect(first).toMatchObject({ title: "Appeler Paul", plannedOn: FRIDAY });
    expect(read(ignoreMatch(draft, first.matches[0]!))).toMatchObject({
      title: "Appeler Paul demain",
      plannedOn: THURSDAY,
      matches: [],
    });
  });

  it("gives way to a date pressed, and stays in the title", () => {
    const next = chooseDate(draft, read(draft), "planned", "2027-01-18");
    expect(read(next)).toMatchObject({
      title: "Appeler Paul demain",
      plannedOn: "2027-01-18",
    });
  });

  it("comes off when it is pressed", () => {
    expect(
      read(chooseDate(draft, read(draft), "planned", FRIDAY)),
    ).toMatchObject({ title: "Appeler Paul demain", plannedOn: null });
  });

  it("leaves the other date alone", () => {
    const next = chooseDate(draft, read(draft), "due", "2027-01-22");
    expect(read(next)).toMatchObject({
      title: "Appeler Paul",
      plannedOn: FRIDAY,
      dueOn: "2027-01-22",
    });
  });
});

it("takes off the date chosen when it is pressed again", () => {
  const draft = typed("Appeler Paul");
  expect(
    read(chooseDate(draft, read(draft), "planned", THURSDAY)).plannedOn,
  ).toBeNull();
});

describe("the project", () => {
  const draft = typed("Appeler Paul");
  const inProject = chooseProject(draft, read(draft), project);

  it("gives its space, kept once it is taken off", () => {
    expect(read(inProject)).toMatchObject({
      space: "perso",
      project,
      place: { projectId: project.id },
    });
    const without = chooseProject(inProject, read(inProject), null);
    expect(read(without).place).toEqual({ space: "perso" });
  });

  it("leaves with its space", () => {
    expect(read(chooseSpace(inProject, read(inProject), "pro"))).toMatchObject({
      project: null,
      place: { space: "pro" },
    });
    expect(
      read(chooseSpace(inProject, read(inProject), "perso")).project,
    ).toEqual(project);
  });

  it.each<[string, Partial<Project>]>([
    ["deleted", { deletedAt: "2027-01-14T08:00:00.000Z" }],
    ["archived", { archived: true }],
  ])("is not used once it is %s", (_, changes) => {
    const projects = new Map([[project.id, { ...project, ...changes }]]);
    expect(read(inProject, { projects })).toMatchObject({
      project: null,
      place: { space: "perso" },
    });
  });

  it("is not lost while the projects are not read yet", () => {
    expect(read(inProject, { projects: undefined }).place).toEqual({
      projectId: project.id,
    });
  });
});

it("puts the todo in the project of the screen, unless told otherwise", () => {
  const open = sampleProject({ name: "Vacances", space: "perso" });
  const context = {
    startDate: null,
    startProjectId: open.id,
    projects: new Map([[open.id, open]]),
  };
  const first = read(typed("Réserver"), context);
  expect(first.place).toEqual({ projectId: open.id });
  expect(first.space).toBe("perso");
  const inContext = (draft: CaptureDraft) => read(draft, context).place;
  expect(inContext(chooseSpace(typed("a"), first, "perso"))).toEqual({
    projectId: open.id,
  });
  expect(inContext(chooseSpace(typed("a"), first, "pro"))).toEqual({
    space: "pro",
  });
  expect(inContext(chooseProject(typed("a"), first, null))).toEqual({
    space: "perso",
  });
});
