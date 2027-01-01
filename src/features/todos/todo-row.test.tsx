import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { UndoProvider } from "@/components/undo";
import { sampleTodo } from "@/lib/model/samples";

import { TodoRow } from "./todo-row";
import { useTodoActions } from "./use-todo-actions";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

const TODAY = "2027-01-14";
const todo = sampleTodo({ title: "Relire", dueOn: "2027-01-29" });

function Row() {
  const actions = useTodoActions(TODAY);
  return (
    <TodoRow
      item={{ todo, space: "pro", project: null }}
      today={TODAY}
      actions={actions}
    />
  );
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  render(
    <UndoProvider>
      <Row />
    </UndoProvider>,
  );
});

const due = () => screen.getByText(/29/);
const opened = () => new URLSearchParams(window.location.search).get("todo");

it("opens with a click that no press made, as an assistive tool does", () => {
  fireEvent.click(due());
  expect(opened()).toBe(todo.id);
});

it("does not open when the finger slid, even back to its place", () => {
  const at = (clientX: number) => ({
    clientX,
    clientY: 10,
    pointerType: "touch",
    isPrimary: true,
    pointerId: 1,
  });
  fireEvent.pointerDown(due(), at(200));
  fireEvent.pointerMove(due(), at(160));
  fireEvent.pointerMove(due(), at(200));
  fireEvent.pointerUp(due(), at(200));
  fireEvent.click(due(), { detail: 1 });
  expect(opened()).toBeNull();

  fireEvent.pointerDown(due(), at(200));
  fireEvent.pointerUp(due(), at(200));
  fireEvent.click(due(), { detail: 1 });
  expect(opened()).toBe(todo.id);
});

it("does not open when the press began on what covered the row", () => {
  fireEvent.pointerDown(document.body);
  fireEvent.click(due(), { detail: 1 });
  expect(opened()).toBeNull();
});
