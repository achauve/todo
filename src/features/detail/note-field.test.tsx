import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { NoteField } from "./note-field";
import { NoteMarkdown } from "./note-markdown";

async function show(note: string) {
  const props = {
    unsaved: undefined,
    onType: vi.fn(),
    onSave: vi.fn(async (text: string) => text),
    onEnd: vi.fn(),
    onTask: vi.fn(),
  };
  render(<NoteField title="Relire le devis" note={note} {...props} />);
  await vi.waitFor(() =>
    expect(document.querySelector("[data-at]")).not.toBeNull(),
  );
  return props;
}

it("formats the note", async () => {
  await show(
    "# Comité\n### Détail\n**gras** et *penché*\n\n1. un\n   - deux\n\n> cité\n\n```\ncode\n```",
  );
  expect(screen.getByRole("heading", { level: 4 })).toHaveTextContent("Comité");
  expect(screen.getByRole("heading", { level: 6 })).toHaveTextContent("Détail");
  expect(screen.getByText("gras").closest("strong")).not.toBeNull();
  expect(screen.getByText("penché").closest("em")).not.toBeNull();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(screen.getByText("cité").closest("blockquote")).not.toBeNull();
  expect(screen.getByText("code").closest("pre")).not.toBeNull();
});

it("keeps the lines of a note", async () => {
  await show("Léa\nKarim\n  Nadia");
  expect(screen.getByRole("region", { name: "Note" }).textContent).toBe(
    "Léa\nKarim\nNadia",
  );
});

it("does nothing of a script, of an image or of another address", async () => {
  const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
  const note = [
    "<script>alert(1)</script>",
    '<img src="https://example.com/a.png" onerror="alert(1)">',
    "[piège](javascript:alert(1))",
    "[piège](JaVaScRiPt&#58;alert(1))",
    "[piège](data:text/html,<script>alert(1)</script>)",
    "![photo](https://example.com/photo.png)",
    "![piège](javascript:alert(1))",
  ].join("\n");
  await show(note);
  const region = screen.getByRole("region", { name: "Note" });
  expect(region.querySelector("script, img, iframe, style")).toBeNull();
  expect(region).toHaveTextContent("<script>alert(1)</script>");
  expect(region).toHaveTextContent("[piège](javascript:alert(1))");
  for (const link of region.querySelectorAll("a")) {
    expect(link.href).toMatch(/^https:\/\/example\.com\//);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  expect(screen.getByRole("link", { name: /^photo/ })).toBeVisible();
  expect(alert).not.toHaveBeenCalled();
});

it("ticks a box without writing the note", async () => {
  const NOTE = "Liste\n- [ ] Lait **frais**\n- [x] Pain";
  const { onTask } = await show(NOTE);
  const milk = screen.getByRole("checkbox", { name: "Lait frais" });
  expect(milk).not.toBeChecked();
  fireEvent.click(milk);
  expect(onTask).toHaveBeenCalledWith(NOTE, 8, true);
  fireEvent.click(screen.getByRole("checkbox", { name: "Pain" }));
  expect(onTask).toHaveBeenLastCalledWith(NOTE, 29, false);
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("is written from the button, from its end, and read again with « OK »", async () => {
  const { onSave } = await show("Un\nDeux");
  fireEvent.click(screen.getByRole("button", { name: "Modifier la note" }));
  const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Note",
  });
  expect(field).toHaveFocus();
  expect(field.selectionStart).toBe(7);
  fireEvent.change(field, { target: { value: "Un" } });
  fireEvent.click(screen.getAllByRole("button", { name: /^OK/ })[0]!);
  expect(onSave).toHaveBeenCalledWith("Un");
  expect(screen.queryByRole("textbox")).toBeNull();
});

it.each([
  ["nested quotes", ">".repeat(10_000)],
  [
    "nested lists",
    Array.from({ length: 130 }, (_, i) => `${" ".repeat(i)}- a`).join("\n"),
  ],
  ["open brackets", "[".repeat(10_000)],
  ["stars", "*a **b ".repeat(1_400)],
])("shows a note of %s, as it is typed when too deep", (_, note) => {
  render(<NoteMarkdown note={note} onTask={vi.fn()} />);
  expect(document.body).not.toBeEmptyDOMElement();
});
