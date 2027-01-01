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

import { ProjectsScreen } from "./projects-screen";

const router = vi.hoisted(() => ({ search: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/projets",
  useSearchParams: () => new URLSearchParams(router.search),
  useRouter: () => router,
}));

const db = getLocalDb();
const SITE = sampleProject({ name: "Refonte du site", space: "pro" });
const inSite = (changes: Partial<Todo> = {}) =>
  sampleTodo({ space: null, projectId: SITE.id, ...changes });

beforeEach(async () => {
  router.search = "";
  router.push.mockClear();
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  act(clearFilters);
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(projects: Project[], todos: Todo[] = [], open?: Project) {
  await db.projects.bulkAdd(projects);
  await db.todos.bulkAdd(todos);
  if (open !== undefined) router.search = `id=${open.id}`;
  render(
    <UndoProvider>
      <ProjectsScreen />
    </UndoProvider>,
  );
}

const button = (name: string) => screen.findByRole("button", { name });
const press = async (name: string) => fireEvent.click(await button(name));
const pressIn = async (dialog: string, name: string) =>
  fireEvent.click(
    within(await screen.findByRole("dialog", { name: dialog })).getByRole(
      "button",
      { name },
    ),
  );
const chooseAction = async (name: string) => {
  await press("Actions du projet");
  fireEvent.click(await screen.findByRole("menuitem", { name }));
};

it("lists the projects of the filter, with what is left to do", async () => {
  await show(
    [
      SITE,
      sampleProject({ name: "Vacances", space: "perso" }),
      sampleProject({ name: "Salon", space: "pro", archived: true }),
    ],
    [inSite(), inSite({ status: "waiting" })],
  );
  const link = await screen.findByRole("link", { name: /^Refonte/ });
  expect(link).toHaveTextContent("1 à faire");
  expect(link).toHaveAttribute("href", `/projets?id=${SITE.id}`);
  expect(screen.queryByText("Salon")).toBeNull();
  act(() => setSpaceFilter("perso"));
  expect(screen.queryByText("Refonte du site")).toBeNull();
  expect(screen.getByText("Vacances")).toBeVisible();
  expect(screen.queryByText("Archivés")).toBeNull();
});

it("keeps every project under a priority, which only changes the counts", async () => {
  const archived = sampleProject({
    name: "Salon",
    space: "pro",
    archived: true,
  });
  await show(
    [SITE, sampleProject({ name: "Vacances", space: "perso" }), archived],
    [inSite({ priority: "P0" }), inSite({ priority: "P1" }), inSite()],
  );
  const link = await screen.findByRole("link", { name: /^Refonte/ });
  await press("Archivés 1");
  act(() => togglePriorityFilter("P0"));
  expect(link).toHaveTextContent("1 P0 à faire");
  expect(screen.getByRole("link", { name: /^Salon/ })).toHaveTextContent(
    "Aucun P0 à faire",
  );
  act(() => togglePriorityFilter("P1"));
  expect(link).toHaveTextContent("2 P0 ou P1 à faire");
  act(() => togglePriorityFilter("P2"));
  expect(link).toHaveTextContent("2 avec priorité");
  expect(screen.getByRole("link", { name: "Vacances" })).toBeVisible();
});

it("filters a project by priority, never by space", async () => {
  setSpaceFilter("perso");
  await show(
    [SITE],
    [
      inSite({ title: "Un", priority: "P0" }),
      inSite({ title: "Deux", status: "waiting" }),
      inSite({ title: "Trois", status: "done", priority: "P1" }),
    ],
    SITE,
  );
  const row = (name: RegExp) => screen.queryByRole("checkbox", { name });
  await screen.findByRole("checkbox", { name: "Un (Pro)" });
  const levels = () =>
    screen.queryByRole("group", { name: "Priorités affichées" });
  expect(row(/^Deux/)).toBeVisible();
  expect(screen.queryByText(/masqué/)).toBeNull();
  // On mobile, it only shows when it filters, and without the space.
  expect(levels()).toBeNull();

  // The todos show before React runs the effects of the screen, where it starts
  // to follow the filters: a change made in between is only read then.
  act(() => togglePriorityFilter("P0"));
  await waitFor(() => expect(levels()).toBeVisible());
  expect(screen.queryByRole("group", { name: "Espace affiché" })).toBeNull();
  expect(row(/^Un/)).toBeVisible();
  expect(row(/^Deux/)).toBeNull();
  expect(screen.getByText(/^2 todos masqués par le filtre\./)).toBeVisible();

  act(() => togglePriorityFilter("P0"));
  act(() => togglePriorityFilter("P2"));
  expect(
    screen.getByRole("heading", { name: "Aucun P2 dans ce projet" }),
  ).toBeVisible();
  await press("Tout afficher");
  expect(row(/^Deux/)).toBeVisible();
  act(() => setSpaceFilter("perso"));
  expect(row(/^Un/)).toBeVisible();
  expect(row(/^Deux/)).toBeVisible();
  expect(screen.queryByText(/masqué/)).toBeNull();
});

it("creates a project, but not twice the same name in a space", async () => {
  await show([
    SITE,
    sampleProject({ name: "Salon", space: "pro", archived: true }),
  ]);
  await press("Nouveau projet");
  const name = await screen.findByRole("textbox", { name: "Nom" });
  const create = screen.getByRole("button", { name: "Créer" });
  expect(create).toBeDisabled();
  fireEvent.change(name, { target: { value: " refonte du SITE " } });
  expect(screen.getByText("Un projet Pro porte déjà ce nom.")).toBeVisible();
  expect(create).toBeDisabled();
  fireEvent.change(name, { target: { value: "Salon" } });
  expect(
    screen.getByText("Un projet Pro archivé porte déjà ce nom."),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
  fireEvent.click(create);
  await waitFor(() => expect(router.push).toHaveBeenCalledOnce());
  const added = (await db.projects.toArray()).find(
    ({ name: saved, space }) => saved === "Salon" && space === "perso",
  );
  expect(router.push).toHaveBeenCalledWith(`/projets?id=${added?.id}`);
});

it("moves to the other space with its todos", async () => {
  const todo = inSite();
  await show([SITE], [todo], SITE);
  await chooseAction("Renommer ou changer d’espace");
  const name = await screen.findByRole("textbox", { name: "Nom" });
  // Its own name is no twin.
  expect(name).toHaveValue("Refonte du site");
  fireEvent.change(name, { target: { value: "Blog" } });
  fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  expect(await screen.findByRole("heading", { name: "Blog" })).toBeVisible();
  expect(
    await screen.findByRole("checkbox", { name: "Appeler Paul (Perso)" }),
  ).toBeVisible();
  // The rule: the space is the one of the project, the todo is not written.
  expect(await db.todos.get(todo.id)).toEqual(todo);
});

it("asks before archiving what still has todos, and only then", async () => {
  await show([SITE], [inSite(), inSite({ status: "waiting" })], SITE);
  await chooseAction("Archiver");
  const title = "Archiver Refonte du site ?";
  expect(
    await screen.findByText(/^Il lui reste 1 todo à faire et 1/),
  ).toBeVisible();
  await pressIn(title, "Annuler");
  expect((await db.projects.get(SITE.id))?.archived).toBe(false);
  await chooseAction("Archiver");
  await pressIn(title, "Archiver");
  expect(await screen.findByText("Refonte du site est archivé")).toBeVisible();
  expect(router.push).toHaveBeenCalledWith("/projets");
  await press("Annuler");
  await waitFor(async () =>
    expect((await db.projects.get(SITE.id))?.archived).toBe(false),
  );
});

it("archives at once when nothing is left", async () => {
  await show([SITE], [inSite({ status: "done" })], SITE);
  await chooseAction("Archiver");
  expect(await screen.findByText("Refonte du site est archivé")).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("unarchives from the bottom of the list", async () => {
  await show([{ ...SITE, archived: true }], [inSite()]);
  await press("Archivés 1");
  expect(screen.getByText("1 todo encore à faire")).toBeVisible();
  await press("Désarchiver Refonte du site");
  expect(await screen.findByText("1 à faire")).toBeVisible();
  expect((await db.projects.get(SITE.id))?.archived).toBe(false);
});

it("deletes the project and keeps its todos in the same space", async () => {
  const todo = inSite();
  await show([SITE], [todo], SITE);
  await chooseAction("Supprimer");
  expect(
    await screen.findByText(
      "Son todo n’est pas supprimé. Il reste en Pro, sans projet.",
    ),
  ).toBeVisible();
  await pressIn("Supprimer Refonte du site ?", "Supprimer le projet");
  expect(await screen.findByText("Refonte du site est supprimé")).toBeVisible();
  expect((await db.todos.get(todo.id))?.deletedAt).toBeNull();
  await press("Annuler");
  await waitFor(async () =>
    expect((await db.projects.get(SITE.id))?.deletedAt).toBeNull(),
  );
});

it("groups its todos by state, and takes up again the ones on hold", async () => {
  await show(
    [SITE],
    [
      inSite({ title: "Sans date" }),
      inSite({ title: "Du jour", plannedOn: localToday() }),
      inSite({ title: "Suspendu", status: "waiting" }),
      inSite({
        title: "Fini",
        status: "done",
        statusAt: new Date().toISOString(),
      }),
    ],
    SITE,
  );
  const group = (name: string) => screen.findByRole("region", { name });
  const names = within(await group("À faire 2"))
    .getAllByRole("checkbox")
    .map((box) => box.getAttribute("aria-label"));
  expect(names).toEqual(["Du jour (Pro)", "Sans date (Pro)"]);
  expect(
    within(await group("Terminés 1")).getByText(/^aujourd’hui$/),
  ).toHaveTextContent("Fait aujourd’hui");
  expect(
    within(await group("En attente 1")).getByRole("checkbox", {
      name: "Suspendu (Pro, en attente)",
    }),
  ).not.toBeChecked();
  await press("Reprendre : Suspendu");
  expect(await group("À faire 3")).toBeVisible();
});

it("offers to add a todo to an empty project, unless it is archived", async () => {
  const archived = { ...SITE, archived: true };
  await show([archived], [], archived);
  expect(await screen.findByText(/^Il est archivé/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Ajouter un todo" })).toBeNull();
  await chooseAction("Désarchiver");
  expect(await button("Ajouter un todo")).toBeVisible();
});

it("says when the project is not there any more", async () => {
  await show([], [], SITE);
  expect(
    await screen.findByRole("heading", { name: "Ce projet n’existe plus" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Voir les projets" })).toBeVisible();
});
