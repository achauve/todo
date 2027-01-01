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
import { QuickCapture } from "@/features/capture/quick-capture";
import { clearCapture, updateCapture } from "@/lib/local-db/capture-store";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";

import { SearchScreen } from "./search-screen";

const router = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/recherche",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

const db = getLocalDb();

beforeEach(async () => {
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  vi.clearAllMocks();
  act(() => {
    clearFilters();
    clearCapture();
  });
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function search(query: string, ...rows: Partial<Todo>[]) {
  await db.todos.bulkAdd(rows.map((row) => sampleTodo(row)));
  render(
    <UndoProvider>
      <QuickCapture>
        <SearchScreen />
      </QuickCapture>
    </UndoProvider>,
  );
  const field = screen.getByRole("searchbox");
  expect(field).toHaveFocus();
  fireEvent.change(field, { target: { value: query } });
  return field;
}

const ROWS: Partial<Todo>[] = [
  { title: "Réserver la salle de réunion", space: "pro" },
  { title: "Le calendrier", note: "Vu en réunion", space: "perso" },
  { title: "Réunion annuelle", space: "pro", status: "done" },
  { title: "Autre chose" },
];

it("groups the results, marks the words and shows the note", async () => {
  await search("REUNION", ...ROWS);
  const open = await screen.findByRole("region", {
    name: "À faire et en attente 2",
  });
  expect(within(open).getAllByRole("checkbox")).toHaveLength(2);
  expect(
    within(open)
      .getAllByText("réunion")
      .map(({ tagName }) => tagName),
  ).toEqual(["MARK", "MARK"]);
  expect(within(open).getByText("Vu en", { exact: false })).toBeVisible();
  const done = screen.getByRole("region", { name: "Terminés 1" });
  expect(within(done).getByRole("checkbox")).toBeChecked();
});

it("keeps a todo in its place once it is ticked", async () => {
  await search(
    "devis",
    { title: "Devis un", dueOn: "2027-01-10" },
    { title: "Devis deux", dueOn: "2027-01-11" },
    { title: "Devis trois", dueOn: "2027-01-12" },
  );
  const names = () =>
    screen
      .getAllByRole("checkbox")
      .map((checkbox) => checkbox.getAttribute("aria-label"));
  const [first] = await screen.findAllByRole("checkbox");
  const before = names();
  expect(before).toHaveLength(3);
  fireEvent.click(first!);
  await waitFor(() => expect(screen.getAllByRole("checkbox")[0]).toBeChecked());
  expect(names()).toEqual(before);
});

it("applies the filter and counts the results it hides", async () => {
  await search("reunion", ...ROWS);
  act(() => setSpaceFilter("perso"));
  expect(
    await screen.findByText(/2 résultats Pro masqués par le filtre/),
  ).toBeVisible();
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  act(() => togglePriorityFilter("P0"));
  expect(
    screen.getByRole("heading", {
      name: "Aucun P0 en Perso pour « reunion »",
    }),
  ).toBeVisible();
  expect(
    screen.getByText(/^3 résultats sont masqués par les filtres/),
  ).toBeVisible();
});

it("adds what it did not find, without losing a todo being typed", async () => {
  await search("parasol");
  const add = await screen.findByRole("button", {
    name: "Ajouter « parasol »",
  });
  fireEvent.click(add);
  const title = () =>
    within(screen.getByRole("dialog")).getByRole("textbox", { name: /titre/i });
  expect(title()).toHaveValue("parasol");
  fireEvent.keyDown(title(), { key: "Escape" });
  expect(router.replace).not.toHaveBeenCalled();
  act(() =>
    updateCapture({
      draft: {
        title: "Déjà tapé",
        ignored: [],
        dueOn: null,
        space: null,
        projectId: null,
      },
    }),
  );
  fireEvent.click(add);
  expect(title()).toHaveValue("Déjà tapé");
});

it("leaves Escape to the detail of a todo, when one is open", async () => {
  const field = await search("x");
  const detail = document.body.appendChild(document.createElement("section"));
  detail.dataset.detail = "";
  window.history.pushState(null, "", "?todo=1");
  fireEvent.keyDown(field, { key: "Escape" });
  expect(router.replace).not.toHaveBeenCalled();
  expect(field).toHaveValue("x");

  // Deleted on another device: the address still has it, the screen does not.
  detail.remove();
  fireEvent.keyDown(field, { key: "Escape" });
  window.history.replaceState(null, "", "/");
  expect(router.replace).toHaveBeenCalledWith("/");
});

it("leaves with Escape, to the day when nothing is behind", async () => {
  const field = await search("x");
  fireEvent.keyDown(field, { key: "Escape" });
  expect(router.replace).toHaveBeenCalledWith("/");
  expect(field).toHaveValue("");
});
