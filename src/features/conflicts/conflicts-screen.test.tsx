import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { UndoProvider } from "@/components/undo";
import { sortConflict } from "@/lib/local-db/conflicts";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Project, Todo } from "@/lib/model/schema";

import { ConflictsScreen } from "./conflicts-screen";

vi.mock("@/lib/local-db/conflicts", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/local-db/conflicts")>();
  return { ...original, sortConflict: vi.fn(original.sortConflict) };
});

const db = getLocalDb();
const setAside = (conflictOf: string) =>
  ({
    conflictOf,
    conflictKind: "edit",
    conflictAt: new Date(2027, 0, 13, 18, 5).toISOString(),
  }) as const;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 14, 10) });
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(todos: Todo[], projects: Project[] = []) {
  await db.projects.bulkAdd(projects);
  await db.todos.bulkAdd(todos);
  render(
    <UndoProvider>
      <ConflictsScreen />
    </UndoProvider>,
  );
}
const conflict = (name: string) => screen.findByRole("region", { name });
const press = (inside: HTMLElement, name: string) =>
  fireEvent.click(within(inside).getByRole("button", { name }));

/** The lines on grey, as « Note : … ». */
const differences = (inside: HTMLElement) =>
  [...inside.querySelectorAll("dl > .bg-secondary")].map(
    (line) =>
      `${line.children[0]!.textContent} : ${line.children[1]!.textContent}`,
  );

it("compares both versions, and says what differs", async () => {
  const project = sampleProject({ name: "Travaux", space: "perso" });
  const todo = sampleTodo({
    title: "Choisir le carrelage",
    space: null,
    projectId: project.id,
    plannedOn: "2027-01-16",
    updatedAt: new Date(2027, 0, 12, 11, 20).toISOString(),
  });
  await show(
    [
      todo,
      {
        ...todo,
        id: sampleTodo().id,
        note: "Le gris clair",
        plannedOn: null,
        priority: "P1",
        ...setAside(todo.id),
      },
    ],
    [project],
  );
  const section = await conflict("Choisir le carrelage");
  expect(within(section).getByText("Todo modifié deux fois")).toBeVisible();
  expect(
    within(section).getByText("Modifiée mardi 12 janvier à 11:20"),
  ).toBeVisible();
  expect(within(section).getByText("Modifiée hier à 18:05")).toBeVisible();
  expect(differences(section)).toEqual([
    "Note : Aucune",
    "Prévu le : sam. 16 janvier",
    "Priorité : Aucune",
    "Note : Le gris clair",
    "Prévu le : Aucune date",
    "Priorité : P1",
  ]);
  expect(within(section).getAllByText("Travaux")).toHaveLength(2);
  expect(within(section).queryByText("Échéance")).toBeNull();
});

it("goes to the next conflict once one is sorted out, and undoes it", async () => {
  const [first, second] = [
    sampleTodo({ title: "Un" }),
    sampleTodo({
      title: "Deux",
      conflictKind: "delete",
      conflictAt: new Date(2027, 0, 12, 11, 20).toISOString(),
    }),
  ] as const;
  await show([
    first,
    sampleTodo({ title: "Un, corrigé", ...setAside(first.id) }),
    second,
  ]);
  press(await conflict("Un"), "Garder celle-ci Version mise de côté");
  expect(await screen.findByText("Version gardée : Un, corrigé")).toBeVisible();
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Deux" })).toHaveFocus(),
  );
  expect(screen.queryByRole("region", { name: "Un" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(await conflict("Un")).toBeVisible();

  press(await conflict("Deux"), "Supprimer le todo");
  await waitFor(async () =>
    expect((await db.todos.get(second.id))?.deletedAt).not.toBeNull(),
  );
  press(await conflict("Un"), "Garder les deux todos");
  expect(
    await screen.findByRole("heading", { name: "Rien à trier" }),
  ).toBeVisible();
  expect(await screen.findByText("Les deux todos sont gardés")).toBeVisible();
});

it("moves the focus even if a sync changes the list before the choice is written", async () => {
  // The latest first.
  const deleted = (title: string, day: number) =>
    sampleTodo({
      title,
      conflictKind: "delete",
      conflictAt: new Date(2027, 0, day).toISOString(),
    });
  await show([deleted("Un", 12), deleted("Deux", 11)]);
  const write = vi.mocked(sortConflict).getMockImplementation()!;
  vi.mocked(sortConflict).mockImplementationOnce(async (...choice) => {
    await db.todos.add(deleted("Trois", 10));
    await conflict("Trois");
    return write(...choice);
  });
  press(await conflict("Un"), "Supprimer le todo");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Deux" })).toHaveFocus(),
  );
});

it("chooses between the names of a project", async () => {
  const project = sampleProject({ name: "Vacances" });
  const copy = { ...project, id: sampleTodo().id, ...setAside(project.id) };
  await show([], [project, { ...copy, name: "Vacances d’été" }]);
  const section = await conflict("Vacances");
  expect(within(section).getByText(/^Projet renommé deux fois\. Les/)) //
    .toBeVisible();
  press(section, "Garder ce nom Version mise de côté");
  await waitFor(async () =>
    expect((await db.projects.get(project.id))?.name).toBe("Vacances d’été"),
  );
});

it("does not offer two projects of the same name", async () => {
  const project = sampleProject({ name: "Vacances", archived: true });
  const copy = { ...project, id: sampleTodo().id, archived: false };
  await show([], [project, { ...copy, ...setAside(project.id) }]);
  const section = await conflict("Vacances");
  expect(within(section).getByText(/^Projet modifié deux fois/)).toBeVisible();
  expect(differences(section)).toEqual(["Archivé : Oui", "Archivé : Non"]);
  expect(within(section).getAllByRole("button")).toHaveLength(2);
});
