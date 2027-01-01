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
import { addDays } from "@/lib/dates/civil-date";
import { localToday } from "@/lib/dates/use-today";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";

import { UpcomingScreen } from "./upcoming-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/a-venir",
  useSearchParams: () => new URLSearchParams(),
}));

const db = getLocalDb();
const TODAY = localToday();

beforeEach(async () => {
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  act(clearFilters);
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(...rows: Partial<Todo>[]): Promise<Todo[]> {
  const todos = rows.map((row) => sampleTodo(row));
  await db.todos.bulkAdd(todos);
  render(
    <UndoProvider>
      <UpcomingScreen />
    </UndoProvider>,
  );
  return todos;
}

it("ticks a todo at its day and at its due date at once", async () => {
  await show({
    title: "Un",
    plannedOn: addDays(TODAY, 1),
    dueOn: addDays(TODAY, 3),
  });
  const boxes = await screen.findAllByRole("checkbox", { name: "Un (Pro)" });
  expect(boxes).toHaveLength(2);
  const [planned, due] = screen.getAllByRole("region");
  expect(within(planned!).queryByText("ce jour")).toBeNull();
  expect(within(due!).getByText("ce jour")).toBeVisible();

  fireEvent.click(boxes[1]!);
  await waitFor(() => {
    for (const box of screen.getAllByRole("checkbox"))
      expect(box).toBeChecked();
  });
  expect(screen.getAllByRole("checkbox")).toHaveLength(2);
});

it("changes the day from the reminder, the due date aside", async () => {
  const dueOn = addDays(TODAY, 3);
  const [todo] = await show({ title: "Un", plannedOn: TODAY, dueOn });
  fireEvent.click(
    await screen.findByRole("button", { name: "Changer le jour : Un" }),
  );
  fireEvent.click(await screen.findByRole("menuitem", { name: /^Demain/ }));
  expect(await screen.findByRole("region", { name: /^Demain/ })).toBeVisible();
  expect(await db.todos.get(todo!.id)).toMatchObject({
    plannedOn: addDays(TODAY, 1),
    dueOn,
  });
});

it("tells an empty screen from a filtered one", async () => {
  await show({ space: "perso", plannedOn: addDays(TODAY, 1) });
  act(() => setSpaceFilter("pro"));
  const heading = (name: string) => screen.findByRole("heading", { name });
  expect(await heading("Rien à venir en Pro")).toBeVisible();
  act(() => togglePriorityFilter("P0"));
  expect(await heading("Aucun P0 à venir en Pro")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Tout afficher" }));
  expect(await screen.findByRole("checkbox")).toBeVisible();
  await db.todos.clear();
  expect(await heading("Rien à venir")).toBeVisible();
});
