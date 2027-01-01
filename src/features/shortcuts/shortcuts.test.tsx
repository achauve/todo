import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setSpaceFilter, useSpaceFilter } from "@/lib/space-filter";

import { SEQUENCE_MS, Shortcuts } from "./shortcuts";
import { ShortcutsSection } from "./shortcuts-section";

const router = vi.hoisted(() => ({ push: vi.fn() }));
const path = vi.hoisted(() => ({ name: "/" }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => path.name,
}));

const onRow = vi.fn();
const Filter = () => <output>{useSpaceFilter()}</output>;

beforeEach(() => {
  path.name = "/";
  router.push.mockClear();
  onRow.mockClear();
  render(
    <Shortcuts>
      <Filter />
      <ShortcutsSection />
      <button type="button" onKeyDown={(event) => onRow(event.key)}>
        Une ligne
      </button>
      <input aria-label="Titre" role="searchbox" defaultValue="Un" />
      <input aria-label="État" type="radio" />
    </Shortcuts>,
  );
});
afterEach(() => {
  vi.useRealTimers();
  act(() => setSpaceFilter("all"));
});

const press = (key: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...init });
const focus = (element: HTMLElement) => act(() => element.focus());

it("goes to a screen with G then its letter, which the row does not get", () => {
  focus(screen.getByRole("button", { name: "Une ligne" }));
  press("g");
  press("w");
  expect(router.push.mock.calls).toEqual([["/en-attente"]]);
  expect(onRow).not.toHaveBeenCalled();

  press("w");
  expect(router.push).toHaveBeenCalledOnce();
  expect(onRow).toHaveBeenCalledWith("w");
});

it("forgets G after a while, or after another key", () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  press("g");
  vi.advanceTimersByTime(SEQUENCE_MS);
  press("a");
  press("g");
  press("x");
  press("a");
  expect(router.push).not.toHaveBeenCalled();
});

it("goes around the filters with F", () => {
  const filter = screen.getByRole("status");
  for (const next of ["pro", "perso", "all"]) {
    press("f");
    expect(filter).toHaveTextContent(next);
  }
});

it("searches with /", () => {
  // As on a French keyboard.
  press("Shift", { shiftKey: true });
  press("/", { shiftKey: true });
  expect(router.push).toHaveBeenCalledWith("/recherche");
});

it("leaves the keys of the browser, and those of a text", () => {
  press("f", { metaKey: true });
  press("f", { ctrlKey: true });
  press("f", { repeat: true });
  focus(screen.getByRole("searchbox"));
  press("f");
  press("?");
  press("/");
  expect(screen.getByRole("status")).toHaveTextContent("all");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(router.push).not.toHaveBeenCalled();

  // No text is typed there.
  focus(screen.getByRole("radio"));
  press("f");
  expect(screen.getByRole("status")).toHaveTextContent("pro");
});

it("shows the help with ?, where the other keys rest", async () => {
  press("?");
  const help = await screen.findByRole("dialog", {
    name: "Raccourcis clavier",
  });
  expect(help).toHaveTextContent("G puis VÀ venir");
  press("f");
  press("Escape");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("all");
});

it("shows the help from the settings", async () => {
  fireEvent.click(screen.getByRole("button", { name: "Voir les raccourcis" }));
  expect(await screen.findByRole("dialog")).toBeVisible();
});
