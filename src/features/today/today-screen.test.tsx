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
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { addDays } from "@/lib/dates/civil-date";
import { formatDay } from "@/lib/dates/format";
import { localToday } from "@/lib/dates/use-today";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";

import { TodayScreen } from "./today-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const db = getLocalDb();
const TODAY = localToday();
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);

beforeEach(async () => {
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  vi.useRealTimers();
  act(clearFilters);
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(...rows: Partial<Todo>[]): Promise<Todo[]> {
  const todos = rows.map((row) => sampleTodo(row));
  await db.todos.bulkAdd(todos);
  render(
    <UndoProvider>
      <TodayScreen />
    </UndoProvider>,
  );
  return todos;
}

const group = (name: RegExp) => screen.findByRole("region", { name });
const box = (name: string) => screen.findByRole("checkbox", { name });
const undo = () => screen.findByRole("button", { name: "Annuler" });

it("shows the late ones apart, with their dates and their project", async () => {
  const project = sampleProject({ name: "Travaux", space: "perso" });
  await db.projects.add(project);
  await show(
    { title: "En retard", plannedOn: YESTERDAY, dueOn: TODAY },
    { title: "Du jour", plannedOn: TODAY, space: null, projectId: project.id },
  );
  const late = within(await group(/^En retard 1/));
  expect(late.getByText("Prévu")).toBeInTheDocument();
  expect(late.getByText(/aujourd’hui/)).toHaveTextContent(
    "Échéance aujourd’hui",
  );
  const today = within(await group(/^Aujourd’hui 1/));
  expect(
    today.getByRole("checkbox", { name: "Du jour (Perso)" }),
  ).not.toBeChecked();
  expect(today.getByText("Travaux")).toBeVisible();
  // The day of the screen goes without saying.
  expect(today.queryByText("Prévu")).toBeNull();
});

it("marks the priority before the title, and nothing without one", async () => {
  await show(
    { title: "Urgent", plannedOn: TODAY, priority: "P0" },
    { title: "Ordinaire", plannedOn: TODAY },
  );
  const today = within(await group(/^Aujourd’hui 2/));
  expect(
    today.getByRole("button", { name: "Priorité P0, Urgent" }),
  ).toBeVisible();
  expect(today.getByRole("button", { name: "Ordinaire" })).toBeVisible();
});

it("ticks a todo, which keeps its place until the message leaves", async () => {
  const [first] = await show(
    { title: "Un", plannedOn: TODAY, dueOn: TODAY },
    { title: "Deux", plannedOn: TODAY },
  );
  fireEvent.click(await box("Un (Pro)"));
  expect(await screen.findByText("Fait : Un")).toBeVisible();
  const today = within(await group(/^Aujourd’hui 1/));
  await waitFor(() => expect(today.getAllByRole("checkbox")[0]).toBeChecked());
  expect(today.getAllByRole("checkbox")).toHaveLength(2);
  expect((await db.todos.get(first!.id))!.status).toBe("done");

  // The message waits while the focus is on it.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  act(() => screen.getByRole("button", { name: "Annuler" }).focus());
  act(() => vi.advanceTimersByTime(20_000));
  expect(screen.getByText("Fait : Un")).toBeVisible();
  act(() => screen.getByRole("button", { name: "Annuler" }).blur());
  act(() => vi.advanceTimersByTime(6_000));
  vi.useRealTimers();
  expect(screen.queryByText("Fait : Un")).toBeNull();
  expect(today.getAllByRole("checkbox")).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: /Faits aujourd’hui 1/ }));
  fireEvent.click(await box("Un (Pro)"));
  await waitFor(() => expect(today.getAllByRole("checkbox")).toHaveLength(2));
});

it("undoes with the button, or with Z outside a field", async () => {
  const [todo] = await show({ title: "Un", plannedOn: TODAY });
  const status = async () => (await db.todos.get(todo!.id))!.status;
  fireEvent.click(await box("Un (Pro)"));
  fireEvent.click(await undo());
  await waitFor(async () => expect(await status()).toBe("open"));

  await waitFor(async () => expect(await box("Un (Pro)")).not.toBeChecked());
  fireEvent.click(await box("Un (Pro)"));
  await undo();
  const field = document.body.appendChild(document.createElement("input"));
  fireEvent.keyDown(field, { key: "z" });
  fireEvent.keyDown(document.body, { key: "z", metaKey: true });
  expect(await status()).toBe("done");
  fireEvent.keyDown(document.body, { key: "z" });
  await waitFor(async () => expect(await status()).toBe("open"));
  field.remove();
});

it("postpones a late todo to tomorrow, its due date aside", async () => {
  const [todo] = await show({
    title: "Un",
    plannedOn: YESTERDAY,
    dueOn: addDays(TODAY, 3),
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Reporter à demain : Un" }),
  );
  expect(await screen.findByText(/^Reporté à demain/)).toBeVisible();
  expect(await db.todos.get(todo!.id)).toMatchObject({
    plannedOn: TOMORROW,
    dueOn: addDays(TODAY, 3),
  });
  fireEvent.click(await undo());
  await waitFor(async () =>
    expect((await db.todos.get(todo!.id))!.plannedOn).toBe(YESTERDAY),
  );
});

it("postpones the late todos the filter shows, in one gesture", async () => {
  const todos = await show(
    { title: "Un", plannedOn: YESTERDAY, space: "pro" },
    { title: "Deux", dueOn: YESTERDAY, space: "pro" },
    { title: "Trois", plannedOn: YESTERDAY, space: "perso" },
  );
  act(() => setSpaceFilter("pro"));
  fireEvent.click(await screen.findByRole("button", { name: "Tout reporter" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: /^Demain/ }));
  expect(await screen.findByText(/^2 todos reportés à demain/)).toBeVisible();
  const planned = async () =>
    (await db.todos.bulkGet(todos.map(({ id }) => id))).map(
      (todo) => todo!.plannedOn,
    );
  expect(await planned()).toEqual([TOMORROW, TOMORROW, YESTERDAY]);
  expect(
    new Set((await db.mutations.toArray()).map(({ gestureId }) => gestureId))
      .size,
  ).toBe(1);
  fireEvent.click(await undo());
  await waitFor(async () =>
    expect(await planned()).toEqual([YESTERDAY, null, YESTERDAY]),
  );
});

it("says what the filter hides, and shows it again", async () => {
  await show(
    { title: "Un", plannedOn: TODAY, space: "pro" },
    { title: "Deux", plannedOn: TODAY, space: "perso" },
  );
  await box("Deux (Perso)");
  act(() => setSpaceFilter("pro"));
  expect(screen.queryByRole("checkbox", { name: "Deux (Perso)" })).toBeNull();
  expect(screen.getByText(/1 todo Perso masqué par le filtre/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Tout afficher" }));
  expect(await box("Deux (Perso)")).toBeVisible();
});

it("combines both filters, and tells the late todos they hide", async () => {
  await show(
    { title: "Un", plannedOn: TODAY, priority: "P0" },
    { title: "Deux", plannedOn: YESTERDAY, priority: "P1" },
    { title: "Trois", dueOn: YESTERDAY },
    { title: "Quatre", plannedOn: TODAY, space: "perso", priority: "P0" },
  );
  await box("Un (Pro)");
  act(() => togglePriorityFilter("P0"));
  expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  expect(
    screen.getByText(/^2 todos masqués par le filtre, dont 2 en retard\./),
  ).toBeVisible();
  act(() => setSpaceFilter("pro"));
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  expect(
    screen.getByText(/^3 todos masqués par les filtres, dont 2 en retard\./),
  ).toBeVisible();

  act(() => togglePriorityFilter("P0"));
  act(() => togglePriorityFilter("P2"));
  expect(
    screen.getByRole("heading", { name: "Aucun P2 en Pro aujourd’hui" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Tout afficher" }));
  expect(screen.getAllByRole("checkbox")).toHaveLength(4);
});

it("tells an empty day from a finished one and from a filtered one", async () => {
  const [todo] = await show({
    title: "Un",
    plannedOn: TODAY,
    space: "pro",
    deletedAt: new Date().toISOString(),
  });
  const heading = (name: string) => screen.findByRole("heading", { name });
  expect(await heading("Rien de prévu aujourd’hui")).toBeVisible();
  await db.todos.update(todo!.id, { deletedAt: null });
  act(() => setSpaceFilter("perso"));
  expect(await heading("Rien en Perso aujourd’hui")).toBeVisible();
  act(clearFilters);
  await db.todos.update(todo!.id, {
    status: "done",
    statusAt: new Date().toISOString(),
  });
  expect(await heading("Tout est fait")).toBeVisible();
});

it("announces the next todo of the filter on an empty day", async () => {
  await show(
    { title: "Un", plannedOn: addDays(TODAY, 9), dueOn: TOMORROW },
    { title: "Deux", plannedOn: addDays(TODAY, 2), space: "perso" },
  );
  expect(await screen.findByText(/^Prochain todo/)).toHaveTextContent(
    "Prochain todo : demain, « Un ».",
  );
  expect(screen.getByRole("link", { name: "Voir À venir" })).toHaveAttribute(
    "href",
    "/a-venir",
  );
  act(() => setSpaceFilter("perso"));
  expect(screen.getByText(/^Prochain todo/)).toHaveTextContent(
    `Prochain todo : ${formatDay(addDays(TODAY, 2), TODAY)}, « Deux ».`,
  );
});
