import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { UndoProvider } from "@/components/undo";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";

import { DoneScreen } from "./done-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/termines",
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

async function show(...rows: Partial<Todo>[]): Promise<Todo[]> {
  const todos = rows.map((row) =>
    sampleTodo({ status: "done", statusAt: new Date().toISOString(), ...row }),
  );
  await db.todos.bulkAdd(todos);
  render(
    <UndoProvider>
      <DoneScreen />
    </UndoProvider>,
  );
  return todos;
}

it("puts a todo back to do, says where it is, and undoes", async () => {
  const [todo] = await show({ title: "Un" }, { title: "Deux", status: "open" });
  const status = async () => (await db.todos.get(todo!.id))!.status;
  fireEvent.click(await screen.findByRole("checkbox"));
  expect(
    await screen.findByText("Remis à faire, dans Boîte de réception"),
  ).toBeVisible();
  expect(await status()).toBe("open");
  expect(
    await screen.findByRole("heading", { name: "Rien de terminé" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  await waitFor(async () => expect(await status()).toBe("done"));
});

it("counts the done todos that the filter hides", async () => {
  await show({ title: "Un", space: "pro" }, { title: "Deux", space: "pro" });
  act(() => setSpaceFilter("perso"));
  expect(
    await screen.findByRole("heading", { name: "Rien de terminé en Perso" }),
  ).toBeVisible();
  expect(
    screen.getByText("2 todos en Pro sont masqués par le filtre."),
  ).toBeVisible();
  act(() => togglePriorityFilter("P0"));
  expect(
    screen.getByRole("heading", { name: "Aucun P0 terminé en Perso" }),
  ).toBeVisible();
});

it("shows the oldest ones on demand, and moves the focus to them", async () => {
  await show(
    ...Array.from({ length: 103 }, (_, index) => ({
      title: `Todo ${index}`,
      // All in one month, long past.
      statusAt: new Date(Date.UTC(2020, 0, 20, 10, -index)).toISOString(),
    })),
  );
  const more = await screen.findByRole("button", {
    name: "Afficher les plus anciens",
  });
  expect(screen.getAllByRole("checkbox")).toHaveLength(100);
  // The whole month, not only the rows that show.
  expect(
    screen.getByRole("heading", { name: "Janvier 2020 103" }),
  ).toBeVisible();
  fireEvent.click(more);
  expect(screen.getAllByRole("checkbox")).toHaveLength(103);
  expect(
    screen.getByRole("checkbox", { name: "Todo 100 (Pro)" }),
  ).toHaveFocus();
  expect(more).not.toBeInTheDocument();
});
