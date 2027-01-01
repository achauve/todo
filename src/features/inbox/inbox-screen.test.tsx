import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { UndoProvider } from "@/components/undo";
import { localToday } from "@/lib/dates/use-today";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Project, Todo } from "@/lib/model/schema";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";

import { InboxScreen } from "./inbox-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/boite-de-reception",
  useSearchParams: () => new URLSearchParams(),
}));

const db = getLocalDb();

beforeEach(async () => {
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  act(clearFilters);
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(
  rows: Partial<Todo>[],
  projects: Partial<Project>[] = [],
): Promise<Todo[]> {
  const notedAt = new Date().toISOString();
  const todos = rows.map((row) => sampleTodo({ notedAt, ...row }));
  await db.todos.bulkAdd(todos);
  await db.projects.bulkAdd(projects.map((row) => sampleProject(row)));
  render(
    <UndoProvider>
      <InboxScreen />
    </UndoProvider>,
  );
  return todos;
}

const button = (name: string) => screen.findByRole("button", { name });
const heading = (name: string) => screen.findByRole("heading", { name });
const press = async (name: string) => fireEvent.click(await button(name));
const openProjects = async (title: string) => {
  await press(`Prévoir : ${title}`);
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Ranger dans un projet" }),
  );
};

it("says when a todo was noted, and plans it for today in one click", async () => {
  const [todo] = await show([{ title: "Demander un devis" }]);
  const group = within(
    await screen.findByRole("region", { name: "Cette semaine 1" }),
  );
  expect(group.getByText(/^aujourd’hui$/)).toHaveTextContent(
    "Noté aujourd’hui",
  );
  await press("Aujourd’hui : Demander un devis");
  expect(await screen.findByText("Prévu aujourd’hui")).toBeVisible();
  expect(await heading("La boîte est vide")).toBeVisible();
  expect((await db.todos.get(todo!.id))?.plannedOn).toBe(localToday());
});

it("puts a todo in a project, its space first, and takes it back", async () => {
  const [todo] = await show(
    [{ title: "Demander un devis", space: "perso" }],
    [
      { name: "Budget", space: "pro" },
      { name: "Vacances", space: "perso" },
      { name: "Archivé", space: "perso", archived: true },
      { name: "Supprimé", deletedAt: new Date().toISOString() },
    ],
  );
  await openProjects("Demander un devis");
  const names = () =>
    screen.getAllByRole("menuitem").map((item) => item.textContent);
  await waitFor(() =>
    expect(names()).toEqual(["Vacances(Perso)", "Budget(Pro)"]),
  );
  expect(screen.getAllByRole("menuitem")[0]).toHaveFocus();

  fireEvent.click(screen.getByRole("menuitem", { name: /^Budget/ }));
  expect(await screen.findByText("Rangé dans Budget")).toBeVisible();
  expect(await heading("La boîte est vide")).toBeVisible();
  expect(await db.todos.get(todo!.id)).toMatchObject({ space: null });

  await press("Annuler");
  expect(
    await screen.findByRole("checkbox", { name: "Demander un devis (Perso)" }),
  ).toBeVisible();
  expect(await db.todos.get(todo!.id)).toMatchObject({
    space: "perso",
    projectId: null,
  });
});

it("offers no project when there is none", async () => {
  await show([{ title: "Demander un devis" }]);
  await press("Prévoir : Demander un devis");
  expect(
    await screen.findByRole("menuitem", { name: /^Demain/ }),
  ).toBeVisible();
  expect(screen.queryByText("Ranger dans un projet")).toBeNull();
});

it("tells an empty inbox from a filtered one", async () => {
  await show([{ space: "pro" }]);
  act(() => setSpaceFilter("perso"));
  expect(await heading("Rien en Perso dans la boîte")).toBeVisible();
  expect(screen.getByText(/1 todo en Pro est masqué/)).toBeVisible();
  act(() => togglePriorityFilter("P0"));
  expect(await heading("Aucun P0 en Perso dans la boîte")).toBeVisible();
  await press("Tout afficher");
  expect(await screen.findByRole("checkbox")).toBeVisible();
});
