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
import { readAll } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import { sampleTodo } from "@/lib/model/samples";
import type { Todo } from "@/lib/model/schema";
import { keepClosedPanels, pressNow, whenShown } from "@/test/when-shown";

import { nextWeekOf } from "./postpone";
import { TodoList, TodoGroup } from "./todo-list";
import { useTodoActions } from "./use-todo-actions";

const address = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(address.search),
}));

const db = getLocalDb();
const TODAY = localToday();

/** The todos still open, or all of them. */
function Screen({ isHistory }: { isHistory: boolean }) {
  const items = useLiveQuery(readAll);
  const actions = useTodoActions(TODAY);
  if (items === undefined) return null;
  return (
    <TodoList>
      <TodoGroup
        title="Groupe"
        today={TODAY}
        actions={actions}
        isHistory={isHistory}
        items={items
          .filter(({ todo }) => isHistory || todo.plannedOn === null)
          .toSorted((a, b) => a.todo.title.localeCompare(b.todo.title))}
      />
    </TodoList>
  );
}

beforeEach(() => openDevice(db, "camille@example.test"));
afterEach(async () => {
  address.search = "";
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(rows: Partial<Todo>[], isHistory = false) {
  const todos = rows.map((row) => sampleTodo(row));
  await db.todos.bulkAdd(todos);
  render(
    <UndoProvider>
      <Screen isHistory={isHistory} />
    </UndoProvider>,
  );
  await screen.findAllByRole("checkbox");
  return todos.map(
    ({ id }) =>
      () =>
        db.todos.get(id),
  );
}

const press = (key: string) =>
  fireEvent.keyDown(document.activeElement!, { key });
const title = (name: string) => screen.getByRole("button", { name });

it("goes from one todo to the next with the arrows", async () => {
  await show([{ title: "Un" }, { title: "Deux" }]);
  press("ArrowDown");
  expect(title("Deux")).toHaveFocus();
  press("ArrowDown");
  press("ArrowDown");
  expect(title("Un")).toHaveFocus();
  press("ArrowUp");
  expect(title("Deux")).toHaveFocus();
});

it("answers to the arrows as soon as the todos show", async () => {
  const shown = whenShown("[data-todo-title]", (first) => {
    pressNow("ArrowDown");
    expect(first).toHaveFocus();
  });
  await show([{ title: "Un" }]);
  await shown;
});

it("answers while the menu that was closed leaves", async () => {
  const release = keepClosedPanels();
  const [read] = await show([{ title: "Un" }]);
  press("ArrowDown");
  press("r");
  const first = await screen.findByRole("menuitem", { name: /^Aujourd’hui/ });
  act(() => first.focus());
  press("Escape");
  await waitFor(() =>
    expect(document.querySelector('[role="menu"]')).toHaveAttribute(
      "data-closed",
    ),
  );
  pressNow("w");
  await waitFor(async () =>
    expect(await read!()).toMatchObject({ status: "waiting" }),
  );
  release();
});

it("undoes with Z as soon as the message shows", async () => {
  const [read] = await show([{ title: "Un" }]);
  press("ArrowDown");
  const shown = whenShown('[role="status"] button', () => pressNow("z"));
  press("w");
  await shown;
  await waitFor(() => expect(screen.queryByText(/^Mis en attente/)).toBeNull());
  await waitFor(async () =>
    expect(await read!()).toMatchObject({ status: "open" }),
  );
});

it("goes on from the todo whose detail is open", async () => {
  const todos = [sampleTodo({ title: "A" }), sampleTodo({ title: "B" })];
  address.search = `todo=${todos[0]!.id}`;
  await show(todos);
  press("ArrowDown");
  expect(title("B")).toHaveFocus();
});

it("ticks and unticks with C", async () => {
  const [read] = await show([{ title: "Un" }]);
  press("ArrowDown");
  press("c");
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeChecked());
  press("c");
  await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeChecked());
  expect(await read!()).toMatchObject({ status: "open" });
});

it.each([
  ["d", addDays(TODAY, 1)],
  ["s", nextWeekOf(TODAY)],
])("postpones with %s, and goes to the next title", async (key, day) => {
  const [read] = await show([{ title: "A" }, { title: "B" }]);
  press("ArrowDown");
  press(key);
  await waitFor(() => expect(title("B")).toHaveFocus());
  expect(await read!()).toMatchObject({ plannedOn: day });
});

it("opens the other dates with R, where the keys do nothing more", async () => {
  const [read] = await show([{ title: "Un" }]);
  press("ArrowDown");
  press("r");
  const menu = await screen.findByRole("menu");
  act(() => menu.focus());
  press("c");
  expect(await read!()).toMatchObject({ status: "open", plannedOn: null });
});

it("sets aside with W, and takes up again", async () => {
  const [read] = await show([{ title: "Un" }]);
  press("ArrowDown");
  press("w");
  await waitFor(async () =>
    expect(await read!()).toMatchObject({ status: "waiting" }),
  );
  // The message comes first: the row, which W reads, says it a moment later.
  await screen.findByRole("checkbox", { name: /en attente/ });
  press("w");
  await waitFor(async () =>
    expect(await read!()).toMatchObject({ status: "open" }),
  );
});

it("only takes up again what is done", async () => {
  const [read] = await show([{ title: "Un", status: "done" }], true);
  press("ArrowDown");
  for (const key of ["d", "s", "r", "w"]) press(key);
  expect(screen.queryByRole("menu")).toBeNull();
  press("c");
  await waitFor(async () =>
    expect(await read!()).toMatchObject({ status: "open", plannedOn: null }),
  );
});
