import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearCapture, readCapture } from "@/lib/local-db/capture-store";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice } from "@/lib/local-db/device";
import { createProject } from "@/lib/local-db/gestures";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";

import { AddButton } from "./add-button";
import { QuickCapture } from "./quick-capture";

const router = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => router.pathname,
  useSearchParams: () => new URLSearchParams(router.search),
}));

const db = getLocalDb();

beforeEach(async () => {
  // Only the clock: the database needs its timers.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 14, 9) });
  router.pathname = "/";
  router.search = "";
  await openDevice(db, "camille@example.test");
});
afterEach(async () => {
  vi.useRealTimers();
  act(clearFilters);
  clearCapture();
  await Promise.all(db.tables.map((table) => table.clear()));
});

const title = () => screen.getByRole("textbox", { name: "Titre du todo" });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const type = (value: string) =>
  fireEvent.change(title(), { target: { value } });
const enter = () => fireEvent.keyDown(title(), { key: "Enter" });
const todos = () => db.todos.toArray();
const chosen = (name: string) => button(name).getAttribute("aria-pressed");

function show() {
  const view = render(
    <QuickCapture>
      <AddButton place="tabs" />
      <input aria-label="Autre champ" />
    </QuickCapture>,
  );
  press("Ajouter un todo");
  return view;
}

describe("adding", () => {
  it("takes a title and Enter, then waits for the next one", async () => {
    show();
    expect(title()).toHaveFocus();
    type("Appeler Paul");
    enter();
    expect(title()).toHaveValue("");
    type("Réserver le train");
    enter();
    await waitFor(async () => expect(await todos()).toHaveLength(2));
    for (const todo of await todos()) {
      expect(todo).toMatchObject({ plannedOn: "2027-01-14", space: "pro" });
    }
    expect(title()).toHaveFocus();
    expect(
      await screen.findByText("Ajouté pour aujourd’hui : Réserver le train"),
    ).toBeVisible();
  });

  it("does nothing without a title, nor for the Enter of a composition", async () => {
    show();
    enter();
    expect(button("Ajouter")).toBeDisabled();
    type("Forêt");
    fireEvent.keyDown(title(), { key: "Enter", isComposing: true });
    expect(title()).toHaveValue("Forêt");
    expect(await todos()).toEqual([]);
  });

  it("gives no date outside of « Aujourd’hui », and the space of the filter", async () => {
    router.pathname = "/boite-de-reception";
    setSpaceFilter("perso");
    show();
    type("Appeler Paul");
    enter();
    await waitFor(async () =>
      expect(await todos()).toMatchObject([
        { plannedOn: null, space: "perso" },
      ]),
    );
  });

  it("gives the least urgent priority of the filter", async () => {
    togglePriorityFilter("P0");
    togglePriorityFilter("P1");
    show();
    expect(button("Priorité : P1")).toBeVisible();
    type("Appeler Paul");
    enter();
    expect(
      await screen.findByText("Ajouté pour aujourd’hui : Appeler Paul"),
    ).toBeVisible();
    expect(await todos()).toMatchObject([{ priority: "P1" }]);
  });

  it("says that the filters hide the todo just added, and why", async () => {
    router.pathname = "/boite-de-reception";
    setSpaceFilter("pro");
    togglePriorityFilter("P0");
    show();
    type("Appeler Paul p1");
    enter();
    expect(
      await screen.findByText(
        "Ajouté en P1, masqué par le filtre : Appeler Paul",
      ),
    ).toBeVisible();
    press("Annuler");
    await waitFor(() => expect(title()).toHaveValue("Appeler Paul p1"));
    expect((await todos())[0]?.deletedAt).not.toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
    enter();
    expect(
      await screen.findByText(
        "Ajouté en Perso et en P1, masqué par les filtres : Appeler Paul",
      ),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
    type("Réserver");
    enter();
    expect(
      await screen.findByText(
        "Ajouté en Perso, masqué par le filtre : Réserver",
      ),
    ).toBeVisible();
  });

  it("starts from the last space used when both are shown", async () => {
    const { unmount } = show();
    fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
    type("Appeler Paul");
    enter();
    await screen.findByText(/^Ajouté/);
    unmount();
    show();
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "Perso" })).toBeChecked(),
    );
  });

  it("makes one line of what is pasted", () => {
    show();
    type("Appeler Paul\n  puis Léa");
    expect(title()).toHaveValue("Appeler Paul puis Léa");
  });

  it("refuses a title too long, without cutting it", () => {
    show();
    type("x".repeat(301));
    expect(title()).toHaveValue("x".repeat(301));
    expect(button("Ajouter")).toBeDisabled();
    expect(screen.getByText(/^Titre trop long : 301/)).toBeVisible();
  });

  it("takes the last one back, ready to be typed again", async () => {
    show();
    type("Appeler Paul demain");
    enter();
    await screen.findByText("Ajouté pour demain : Appeler Paul");
    press("Annuler");
    await waitFor(() => expect(title()).toHaveValue("Appeler Paul demain"));
    expect((await todos())[0]!.deletedAt).not.toBeNull();
  });

  it("gives the text back when the device cannot store it", async () => {
    const failing = vi
      .spyOn(db.todos, "add")
      .mockRejectedValue(new Error("No space left"));
    // `write` reads its tables by name.
    vi.spyOn(db, "table").mockImplementation(((name: string) =>
      name === "todos"
        ? db.todos
        : db.tables.find((table) => table.name === name)) as never);
    show();
    type("Appeler Paul");
    enter();
    await screen.findByText(/^L’appareil n’a pas pu enregistrer/);
    expect(title()).toHaveValue("Appeler Paul");
    expect(failing).toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe("a date in the title", () => {
  it("shows, and can be refused", async () => {
    show();
    type("Appeler Paul demain");
    expect(screen.getByText("Prévu demain, ven. 15 janvier")).toBeVisible();
    expect(chosen("Demain")).toBe("true");
    expect(document.querySelector("mark")).toHaveTextContent("demain");
    press("Ignorer « demain »");
    expect(screen.queryByText(/^Prévu demain/)).toBeNull();
    expect(chosen("Aujourd’hui")).toBe("true");
    enter();
    await waitFor(async () =>
      expect(await todos()).toMatchObject([
        { title: "Appeler Paul demain", plannedOn: "2027-01-14" },
      ]),
    );
  });

  it("is proposed again for the next todo", async () => {
    show();
    type("Appeler Paul demain");
    press("Ignorer « demain »");
    enter();
    type("Appeler Léa demain");
    expect(button("Ignorer « demain »")).toBeVisible();
  });

  it("may be the due date, with its year when it is another one", () => {
    show();
    type("Envoyer le devis avant vendredi");
    expect(screen.getByText("Échéance vendredi 15 janvier")).toBeVisible();
    expect(button("Échéance vendredi 15 janvier")).toHaveTextContent("ven. 15");
    type("Renouveler le passeport le 3 mars 2028");
    expect(screen.getByText("Prévu vendredi 3 mars 2028")).toBeVisible();
  });
});

describe("a priority", () => {
  it("is read in the title with the date, and both are refused at once", async () => {
    show();
    type("Appeler Paul demain p1");
    expect(
      screen.getByText("Prévu demain, ven. 15 janvier. Priorité P1"),
    ).toBeVisible();
    expect(button("Priorité : P1")).toBeVisible();
    press("Ignorer « demain » et « p1 »");
    expect(button("Priorité : aucune")).toBeVisible();
    expect(chosen("Aujourd’hui")).toBe("true");
    type("Appeler Léa p2");
    enter();
    await waitFor(async () =>
      expect(await todos()).toMatchObject([
        { title: "Appeler Léa", priority: "P2" },
      ]),
    );
  });

  it("is chosen, changed and taken off in the list", async () => {
    show();
    type("Appeler Paul");
    press("Priorité : aucune");
    expect(button("Sans priorité")).toHaveFocus();
    press("P0 En premier");
    expect(title()).toHaveFocus();
    press("Priorité : P0");
    expect(button("P0 En premier")).toHaveFocus();
    press("Sans priorité");
    press("Priorité : aucune");
    press("P1 Après les P0");
    enter();
    await waitFor(async () =>
      expect(await todos()).toMatchObject([{ priority: "P1" }]),
    );
    // The next todo starts without.
    expect(button("Priorité : aucune")).toBeVisible();
  });
});

describe("the pickers", () => {
  it("choose another day, then take it off", async () => {
    show();
    type("Appeler Paul");
    press("Choisir une date");
    press("jeudi 21 janvier");
    expect(title()).toHaveFocus();
    expect(button("Prévu jeudi 21 janvier")).toHaveTextContent("jeu. 21");
    press("Prévu jeudi 21 janvier");
    press("Retirer la date");
    enter();
    await waitFor(async () =>
      expect(await todos()).toMatchObject([{ plannedOn: null }]),
    );
  });

  it("choose a project, which gives its space", async () => {
    const projectId = await createProject(db, {
      name: "Vacances",
      space: "perso",
    });
    show();
    type("Réserver le train");
    press("Projet");
    fireEvent.click(await screen.findByRole("button", { name: "Vacances" }));
    expect(screen.getByRole("radio", { name: "Perso" })).toBeChecked();
    enter();
    await waitFor(async () =>
      expect(await todos()).toMatchObject([{ projectId, space: null }]),
    );
  });

  it("close first with Escape, and the panel after them", async () => {
    show();
    press("Échéance");
    const escape = () =>
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    escape();
    expect(screen.queryByRole("button", { name: "Mois suivant" })).toBeNull();
    expect(title()).toHaveFocus();
    escape();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button("Ajouter un todo")).toHaveFocus();
  });
});

describe("the draft", () => {
  it("comes back after the application was closed", async () => {
    const { unmount } = show();
    type("Appeler Paul demain");
    press("Ignorer « demain »");
    fireEvent.click(screen.getByRole("radio", { name: "Perso" }));
    // Stored already: nothing to wait for.
    expect(readCapture().draft?.space).toBe("perso");
    unmount();
    show();
    await waitFor(() => expect(title()).toHaveValue("Appeler Paul demain"));
    expect(screen.queryByText(/^Prévu demain/)).toBeNull();
    expect(screen.getByRole("radio", { name: "Perso" })).toBeChecked();
  });

  it("is not kept without a title", () => {
    const { unmount } = show();
    press("Demain");
    expect(chosen("Demain")).toBe("true");
    unmount();
    show();
    expect(chosen("Demain")).toBe("false");
    expect(chosen("Aujourd’hui")).toBe("true");
  });
});

it("opens with N, but not while typing elsewhere", () => {
  render(
    <QuickCapture>
      <input aria-label="Autre champ" />
    </QuickCapture>,
  );
  fireEvent.keyDown(screen.getByLabelText("Autre champ"), { key: "n" });
  fireEvent.keyDown(document.body, { key: "n", metaKey: true });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.keyDown(document.body, { key: "n" });
  expect(
    within(screen.getByRole("dialog", { name: "Ajouter un todo" })).getByRole(
      "textbox",
    ),
  ).toHaveFocus();
});
