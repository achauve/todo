import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { UndoProvider } from "@/components/undo";
import { openTodo } from "@/features/todos/open-todo";
import { addDays } from "@/lib/dates/civil-date";
import { formatDay } from "@/lib/dates/format";
import { localToday } from "@/lib/dates/use-today";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import {
  clearTypedTexts,
  readTypedTexts,
} from "@/lib/local-db/typed-texts-store";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Project, Todo } from "@/lib/model/schema";
import { keepClosedPanels, pressNow, whenShown } from "@/test/when-shown";

import { TodoDetail } from "./todo-detail";
import { SAVE_DELAY_MS } from "./use-saved-text";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const db = getLocalDb();
const TODAY = localToday();

beforeEach(async () => {
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  act(clearFilters);
  clearTypedTexts();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
  await Promise.all(db.tables.map((table) => table.clear()));
});

async function show(
  changes: Partial<Todo> = {},
  projects: Project[] = [],
): Promise<Todo> {
  const todo = sampleTodo({ title: "Relire le devis", ...changes });
  await db.projects.bulkAdd(projects);
  await db.todos.add(todo);
  openTodo(todo.id);
  render(
    <UndoProvider>
      <TodoDetail />
    </UndoProvider>,
  );
  await screen.findByRole("region", { name: "Détail du todo" });
  return todo;
}

/** The device is full: the database still reads, and writes nothing. */
function refuseWrites() {
  const run = db.transaction.bind(db) as (...args: unknown[]) => unknown;
  return vi
    .spyOn(db, "transaction")
    .mockImplementation(((mode: string, ...rest: unknown[]) =>
      mode === "rw"
        ? Promise.reject(new DOMException("Full", "QuotaExceededError"))
        : run(mode, ...rest)) as never);
}

const stored = (todo: Todo) => db.todos.get(todo.id);
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));
const choose = async (role: string, name: string | RegExp) =>
  fireEvent.click(await screen.findByRole(role, { name }));

it("saves the title as it is typed, but never an empty one", async () => {
  const todo = await show();
  const title = screen.getByRole("textbox", { name: "Titre" });
  // The delay is not waited for: on a busy machine, it could take all the time
  // that `waitFor` gives.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.change(title, { target: { value: "Relire le\nbail" } });
  vi.advanceTimersByTime(SAVE_DELAY_MS - 1);
  expect(await db.mutations.count()).toBe(0);
  vi.advanceTimersByTime(1);
  vi.useRealTimers();
  await waitFor(async () =>
    expect((await stored(todo))?.title).toBe("Relire le bail"),
  );
  fireEvent.change(title, { target: { value: "  " } });
  fireEvent.blur(title);
  await waitFor(() => expect(title).toHaveValue("Relire le bail"));
  expect((await stored(todo))?.title).toBe("Relire le bail");
});

it("finds again what was typed when the page closed before it was saved", async () => {
  const todo = await show({ note: "Page 1" });
  // A page that closes does not wait for the database.
  const write = vi
    .spyOn(db, "transaction")
    .mockReturnValue(new Promise(() => {}) as never);
  fireEvent.change(screen.getByRole("textbox", { name: "Titre" }), {
    target: { value: "Relire le bail" },
  });
  await press("Modifier la note");
  fireEvent.change(screen.getByRole("textbox", { name: "Note" }), {
    target: { value: "Page 2" },
  });
  cleanup();
  write.mockRestore();
  expect(await stored(todo)).toMatchObject({
    title: "Relire le devis",
    note: "Page 1",
  });
  render(<TodoDetail />);
  expect(await screen.findByDisplayValue("Relire le bail")).toBeVisible();
  expect(await screen.findByText("Page 2")).toBeVisible();
});

it("keeps in the field what the database refuses, and saves it later", async () => {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const todo = await show({ note: "Page 1" });
  const refused = refuseWrites();
  const title = screen.getByRole("textbox", { name: "Titre" });
  fireEvent.change(title, { target: { value: "Relire le bail" } });
  fireEvent.blur(title);
  await press("Modifier la note");
  const note = screen.getByRole("textbox", { name: "Note" });
  fireEvent.change(note, { target: { value: "Page 2" } });
  fireEvent.blur(note);
  await waitFor(() => expect(said).toHaveBeenCalledTimes(2));
  expect(title).toHaveValue("Relire le bail");
  expect(screen.getByText("Page 2")).toBeVisible();
  // Neither text goes to the console, which Sentry reads.
  expect(JSON.stringify(said.mock.calls.map(String))).not.toMatch(
    /bail|Page 2/,
  );

  // Closed and opened again, still refused.
  cleanup();
  render(<TodoDetail />);
  expect(await screen.findByDisplayValue("Relire le bail")).toBeVisible();
  expect(screen.getByText("Page 2")).toBeVisible();
  expect(await stored(todo)).toMatchObject({
    title: "Relire le devis",
    note: "Page 1",
  });

  refused.mockRestore();
  fireEvent(document, new Event("visibilitychange"));
  await waitFor(async () =>
    expect(await stored(todo)).toMatchObject({
      title: "Relire le bail",
      note: "Page 2",
    }),
  );
  await waitFor(() => expect(readTypedTexts()).toEqual([]));
  said.mockRestore();
});

it("saves what the database refused when the app is back, its detail closed", async () => {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const todo = await show();
  const refused = refuseWrites();
  fireEvent.change(screen.getByRole("textbox", { name: "Titre" }), {
    target: { value: "Relire le bail" },
  });
  cleanup();
  await waitFor(() => expect(said).toHaveBeenCalled());
  // Without a todo open, only the application itself can save it.
  window.history.replaceState(null, "", "/");
  refused.mockClear();
  render(<TodoDetail />);
  expect(screen.queryByRole("textbox")).toBeNull();
  await waitFor(() => expect(refused).toHaveBeenCalled());
  refused.mockRestore();
  said.mockRestore();
  fireEvent(document, new Event("visibilitychange"));
  await waitFor(async () =>
    expect((await stored(todo))?.title).toBe("Relire le bail"),
  );
});

it("ticks a box in the text that the database refused, and saves both", async () => {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const todo = await show({ note: "- [ ] Lait" });
  await screen.findByRole("checkbox", { name: "Lait" });
  const refused = refuseWrites();
  await press("Modifier la note");
  const note = screen.getByRole("textbox", { name: "Note" });
  fireEvent.change(note, { target: { value: "- [ ] Pain\n- [ ] Lait" } });
  fireEvent.blur(note);
  await waitFor(() => expect(said).toHaveBeenCalled());
  refused.mockRestore();
  said.mockRestore();
  fireEvent.click(screen.getByRole("checkbox", { name: "Lait" }));
  await waitFor(async () =>
    expect((await stored(todo))?.note).toBe("- [ ] Pain\n- [x] Lait"),
  );
  await waitFor(() => expect(readTypedTexts()).toEqual([]));
});

it("knows nothing of what came while it was typed in, until the field is left", async () => {
  const todo = await show({ serverVersion: 3 });
  const title = screen.getByRole("textbox", { name: "Titre" });
  const type = async (text: string) => {
    fireEvent.change(title, { target: { value: text } });
    // Saved without leaving the field, as after a pause.
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(async () => expect((await stored(todo))?.title).toBe(text));
    await waitFor(() => expect(readTypedTexts()).toEqual([]));
  };
  /** The sync sends the queue, and brings the version of another device. */
  const receive = async (serverVersion: number) => {
    await db.mutations.clear();
    await db.todos.update(todo.id, { title: "Ailleurs", serverVersion });
    // Shown nowhere but in this line: the title hides its own.
    await db.todos.update(todo.id, { priority: "P0" });
    await screen.findByText("P0");
  };
  await type("Relire");
  await receive(8);
  expect(title).toHaveValue("Relire");
  await type("Relire le bail");
  expect(await db.mutations.toArray()).toMatchObject([{ baseVersion: 3 }]);

  fireEvent.blur(title);
  await receive(9);
  await waitFor(() => expect(title).toHaveValue("Ailleurs"));
  await type("Ailleurs, relu");
  expect(await db.mutations.toArray()).toMatchObject([{ baseVersion: 9 }]);
});

it("saves what was just typed when the app is left", async () => {
  const todo = await show();
  fireEvent.change(screen.getByRole("textbox", { name: "Titre" }), {
    target: { value: "Relire le bail" },
  });
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("hidden");
  fireEvent(document, new Event("visibilitychange"));
  visibility.mockRestore();
  await waitFor(async () =>
    expect((await stored(todo))?.title).toBe("Relire le bail"),
  );
});

it("never shows the former note again once another one is written", async () => {
  const todo = await show({ note: "Page 1" });
  await press("Modifier la note");
  const note = screen.getByRole("textbox", { name: "Note" });
  fireEvent.change(note, { target: { value: "" } });
  const shown = new Set<string>();
  const observer = new MutationObserver(() => {
    shown.add(
      screen.queryByText("Page 1") === null ? "the new one" : "the former one",
    );
  });
  observer.observe(document.body, { childList: true, subtree: true });
  fireEvent.blur(note);
  await waitFor(async () => expect((await stored(todo))?.note).toBeNull());
  // The screen has read what comes after the note too.
  await db.todos.update(todo.id, { priority: "P0" });
  await screen.findByText("P0");
  observer.disconnect();
  expect([...shown]).toEqual(["the new one"]);
  expect(
    screen.getByRole("button", { name: "Ajouter une note" }),
  ).toBeVisible();
});

it("opens the links of the note apart, and writes it when it is pressed", async () => {
  const todo = await show({ note: "Voir https://example.com/devis." });
  const link = screen.getByRole("link", { name: /^example\.com\/devis/ });
  expect(link).toHaveAttribute("href", "https://example.com/devis");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  fireEvent.click(link);
  expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();

  fireEvent.click(screen.getByText(/^Voir/));
  const note = screen.getByRole("textbox", { name: "Note" });
  expect(note).toHaveFocus();
  fireEvent.change(note, { target: { value: "" } });
  fireEvent.blur(note);
  await waitFor(async () => expect((await stored(todo))?.note).toBeNull());
  expect(
    await screen.findByRole("button", { name: "Ajouter une note" }),
  ).toBeVisible();
});

it("ticks boxes of the note one after the other, in the local database", async () => {
  const todo = await show({ note: "- [ ] Lait\n- [ ] Pain\n- [x] Sel" });
  const box = (name: string) => screen.getByRole("checkbox", { name });
  await screen.findByRole("checkbox", { name: "Lait" });
  // The second press comes before the first one is on the screen.
  fireEvent.click(box("Lait"));
  fireEvent.click(box("Pain"));
  await waitFor(async () =>
    expect((await stored(todo))?.note).toBe(
      "- [x] Lait\n- [x] Pain\n- [x] Sel",
    ),
  );
  await waitFor(() => expect(box("Pain")).toBeChecked());
  fireEvent.click(box("Sel"));
  await waitFor(() => expect(box("Sel")).not.toBeChecked());
  const sent = await db.mutations.where("rowId").equals(todo.id).toArray();
  expect(sent.map(({ fields }) => Object.keys(fields))).toEqual([
    ["note"],
    ["note"],
    ["note"],
  ]);
  expect(screen.queryByText("Annuler")).toBeNull();
});

it("changes both dates", async () => {
  const yesterday = addDays(TODAY, -1);
  const tomorrow = addDays(TODAY, 1);
  const todo = await show({ plannedOn: yesterday });
  await press(/^Prévu le.*, en retard$/);
  await choose("menuitem", /^Demain/);
  await waitFor(async () =>
    expect((await stored(todo))?.plannedOn).toBe(tomorrow),
  );
  await press(/^Échéance.*Ajouter$/);
  await choose("menuitem", /^Aujourd’hui/);
  expect(
    await screen.findByText(`Échéance ${formatDay(TODAY, TODAY)}`),
  ).toBeVisible();
  expect(await stored(todo)).toMatchObject({
    plannedOn: tomorrow,
    dueOn: TODAY,
  });
  await press("Annuler");
  await waitFor(async () => expect((await stored(todo))?.dueOn).toBeNull());
});

it("gives a priority, changes it and takes it off", async () => {
  const todo = await show();
  const priority = async () => (await stored(todo))?.priority;
  await press(/^Priorité.*Ajouter$/);
  expect(
    await screen.findByRole("menuitemradio", { name: "Sans priorité" }),
  ).toBeChecked();
  await choose("menuitemradio", "P1 Après les P0");
  expect(await screen.findByText("Priorité P1")).toBeVisible();
  expect(await priority()).toBe("P1");
  await press(/^Priorité.*P1$/);
  await choose("menuitemradio", "P0 En premier");
  await waitFor(async () => expect(await priority()).toBe("P0"));
  await press(/^Priorité.*P0$/);
  await choose("menuitemradio", "Sans priorité");
  expect(await screen.findByText("Priorité retirée")).toBeVisible();
  expect(await priority()).toBeNull();
  await press("Annuler");
  await waitFor(async () => expect(await priority()).toBe("P0"));
});

it("leaves its project for the other space, and comes back", async () => {
  const project = sampleProject({ name: "Budget", space: "pro" });
  const todo = await show({ space: null, projectId: project.id }, [project]);
  expect(screen.getByRole("radio", { name: "Pro" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
  expect(
    await screen.findByText("Passé en Perso et sorti de Budget"),
  ).toBeVisible();
  expect(await stored(todo)).toMatchObject({ space: "perso", projectId: null });
  await press("Annuler");
  await waitFor(async () =>
    expect(await stored(todo)).toMatchObject({
      space: null,
      projectId: project.id,
    }),
  );
});

it("takes the space of the project it is put in, and keeps it after", async () => {
  const project = sampleProject({ name: "Vacances", space: "perso" });
  const todo = await show({ space: "pro" }, [
    project,
    sampleProject({ name: "Ancien", archived: true }),
  ]);
  await press(/^Projet/);
  expect(await screen.findAllByRole("menuitemradio")).toHaveLength(1);
  await choose("menuitemradio", /^Vacances/);
  await waitFor(() =>
    expect(screen.getByRole("radio", { name: "Perso" })).toBeChecked(),
  );
  await press(/^Projet.*Vacances/);
  await choose("menuitem", "Sans projet");
  expect(await screen.findByText("Sorti de Vacances")).toBeVisible();
  expect(await stored(todo)).toMatchObject({ space: "perso", projectId: null });
});

it("says when a change takes the todo out of the filters, and stays open", async () => {
  const todo = await show({ priority: "P0" });
  setSpaceFilter("pro");
  togglePriorityFilter("P0");
  await press(/^Priorité.*P0$/);
  await choose("menuitemradio", "P1 Après les P0");
  expect(
    await screen.findByText("Passé en P1, masqué par le filtre"),
  ).toBeVisible();
  expect(screen.getByRole("region", { name: "Détail du todo" })).toBeVisible();
  // Out of the list already: nothing leaves it.
  await screen.findByRole("button", { name: /^Priorité.*P1$/ });
  fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
  expect(await screen.findByText("Passé en Perso")).toBeVisible();

  await waitFor(() =>
    expect(screen.getByRole("radio", { name: "Perso" })).toBeChecked(),
  );
  act(clearFilters);
  act(() => setSpaceFilter("perso"));
  fireEvent.click(screen.getByRole("radio", { name: "Pro" }));
  expect(
    await screen.findByText("Passé en Pro, masqué par le filtre"),
  ).toBeVisible();
  await press("Annuler");
  await waitFor(async () => expect((await stored(todo))?.space).toBe("perso"));
});

it("does not apply the space to the list of a project", async () => {
  const project = sampleProject({ name: "Budget", space: "pro" });
  window.history.replaceState(null, "", `/projets?id=${project.id}`);
  await show({ space: null, projectId: project.id, priority: "P0" }, [project]);
  setSpaceFilter("perso");
  togglePriorityFilter("P0");
  await press(/^Priorité.*P0$/);
  await choose("menuitemradio", "Sans priorité");
  expect(
    await screen.findByText("Priorité retirée, masqué par le filtre"),
  ).toBeVisible();
});

it("puts on hold, and says since when", async () => {
  const todo = await show();
  fireEvent.click(screen.getByRole("radio", { name: "En attente" }));
  expect(
    await screen.findByText("Mis en attente, à retrouver dans En attente"),
  ).toBeVisible();
  expect(
    await screen.findByText(/^En attente depuis aujourd’hui\. Noté/),
  ).toBeVisible();
  expect((await stored(todo))?.status).toBe("waiting");
  expect(window.location.search).toBe(`?todo=${todo.id}`);
});

it.each([
  ["done", () => screen.getByRole("radio", { name: "Fait" })],
  ["deleted", () => screen.getByRole("button", { name: "Supprimer le todo" })],
])("closes once the todo is %s, with a way back", async (what, control) => {
  const todo = await show();
  const back = vi.spyOn(window.history, "back").mockReturnValue();
  fireEvent.click(control());
  expect(back).toHaveBeenCalledOnce();
  back.mockRestore();
  await waitFor(async () => {
    const row = await stored(todo);
    expect(
      what === "done" ? row?.status === "done" : row?.deletedAt,
    ).toBeTruthy();
  });
  await press("Annuler");
  await waitFor(async () =>
    expect(await stored(todo)).toMatchObject({
      status: "open",
      deletedAt: null,
    }),
  );
});

it("lets go of the field before the panel, with Escape", async () => {
  await show();
  const back = vi.spyOn(window.history, "back").mockReturnValue();
  const title = screen.getByRole("textbox", { name: "Titre" });
  act(() => title.focus());
  fireEvent.keyDown(title, { key: "Escape" });
  expect(title).not.toHaveFocus();
  expect(back).not.toHaveBeenCalled();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(back).toHaveBeenCalledOnce();
  back.mockRestore();
});

it("has the focus, and answers to Escape, as soon as it shows", async () => {
  const back = vi.spyOn(window.history, "back").mockReturnValue();
  const shown = whenShown("[data-detail]", (panel) => {
    expect(panel).toHaveFocus();
    pressNow("Escape");
    expect(back).toHaveBeenCalledOnce();
  });
  await show();
  await shown;
  back.mockRestore();
});

it("closes its menu first with Escape, and itself while the menu leaves", async () => {
  keepClosedPanels();
  const back = vi.spyOn(window.history, "back").mockReturnValue();
  await show();
  const openMenu = async () => {
    await press(/^Priorité/);
    const first = await screen.findByRole("menuitemradio", { name: /^P0/ });
    act(() => first.focus());
    return first;
  };
  fireEvent.keyDown(await openMenu(), { key: "Escape" });
  await waitFor(() =>
    expect(document.querySelector('[role="menu"]')).toHaveAttribute(
      "data-closed",
    ),
  );
  expect(back).not.toHaveBeenCalled();
  // The focus is still in the menu that leaves.
  pressNow("Escape");
  expect(document.querySelector('[role="menu"]')).not.toBeNull();
  expect(back).toHaveBeenCalledOnce();
  back.mockRestore();
});

it("keeps the focus from one todo to the next, then gives it back", async () => {
  const [one, two] = [
    sampleTodo({ title: "Un" }),
    sampleTodo({ title: "Deux" }),
  ];
  await db.todos.bulkAdd([one, two]);
  const page = () => (
    <UndoProvider>
      <button data-todo-title={one.id}>Un</button>
      <button data-todo-title={two.id}>Deux</button>
      <TodoDetail />
    </UndoProvider>
  );
  openTodo(one.id);
  const { rerender } = render(page());
  await screen.findByDisplayValue("Un");
  openTodo(two.id);
  rerender(page());
  await screen.findByDisplayValue("Deux");
  await waitFor(() =>
    expect(
      screen.getByRole("region", { name: "Détail du todo" }),
    ).toHaveFocus(),
  );
  window.history.replaceState(null, "", "/");
  rerender(page());
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Deux" })).toHaveFocus(),
  );
});

it("shows nothing for a todo that is not there", () => {
  openTodo("11111111-1111-4111-8111-111111111111");
  const { container } = render(<TodoDetail />);
  expect(container).toBeEmptyDOMElement();
});

it("sends what was just typed before the deletion, never after", async () => {
  const todo = await show();
  const title = screen.getByRole("textbox", { name: "Titre" });
  act(() => title.focus());
  fireEvent.change(title, { target: { value: "Relire le bail" } });
  // As on an iPhone, the button does not take the focus.
  fireEvent.click(screen.getByRole("button", { name: "Supprimer le todo" }));
  await waitFor(async () =>
    expect((await stored(todo))?.deletedAt).not.toBeNull(),
  );
  cleanup();
  await expect
    .poll(async () =>
      (await db.mutations.orderBy("seq").toArray()).map(({ type }) => type),
    )
    .toEqual(["update", "delete"]);
});
