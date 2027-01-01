import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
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

import { WaitingScreen } from "./waiting-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/en-attente",
  useSearchParams: () => new URLSearchParams(),
}));

const db = getLocalDb();
const TODAY = localToday();
/** Noon, `days` days ago. */
const ago = (days: number) =>
  new Date(`${addDays(TODAY, -days)}T12:00:00`).toISOString();

beforeEach(async () => {
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  act(clearFilters);
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(...rows: Partial<Todo>[]): Promise<Todo[]> {
  const todos = rows.map((row) => sampleTodo({ status: "waiting", ...row }));
  await db.todos.bulkAdd(todos);
  render(
    <UndoProvider>
      <WaitingScreen />
    </UndoProvider>,
  );
  return todos;
}

it("lists the oldest first, with how long each one waits", async () => {
  await show(
    { title: "Récent", statusAt: ago(2) },
    { title: "Ancien", statusAt: ago(23) },
    { title: "À faire", status: "open" },
  );
  const boxes = await screen.findAllByRole("checkbox");
  expect(boxes.map((box) => box.getAttribute("aria-label"))).toEqual([
    "Ancien (Pro, en attente)",
    "Récent (Pro, en attente)",
  ]);
  expect(screen.getByText("23 jours")).toHaveTextContent(
    "En attente depuis 23 jours",
  );
  expect(screen.queryByRole("button", { name: /^Reporter/ })).toBeNull();
});

it("takes a todo back in one gesture, says where it is, and undoes", async () => {
  const [todo] = await show({ title: "Un", plannedOn: addDays(TODAY, 3) });
  const status = async () => (await db.todos.get(todo!.id))!.status;
  fireEvent.click(
    await screen.findByRole("button", { name: "Reprendre : Un" }),
  );
  expect(
    await screen.findByText("Repris, à retrouver dans À venir"),
  ).toBeVisible();
  expect(await status()).toBe("open");
  expect(
    await screen.findByRole("heading", { name: "Rien en attente" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  await waitFor(async () => expect(await status()).toBe("waiting"));
});

it("finishes a todo, and tells an empty screen from a filtered one", async () => {
  await show({ title: "Un", space: "pro" });
  act(() => setSpaceFilter("perso"));
  expect(
    await screen.findByRole("heading", { name: "Rien en attente en Perso" }),
  ).toBeVisible();
  act(() => togglePriorityFilter("P0"));
  expect(
    screen.getByRole("heading", { name: "Aucun P0 en attente en Perso" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Tout afficher" }));
  fireEvent.click(await screen.findByRole("checkbox"));
  expect(await screen.findByText("Fait : Un")).toBeVisible();
  expect((await db.todos.toArray())[0]!.status).toBe("done");
});
