import { describe, expect, it } from "vitest";

import { parseTitle } from "./parse-title";

const THURSDAY = "2027-01-14";
const FRIDAY = "2027-01-15";
const read = (text: string, ignored: string[] = []) =>
  parseTitle(text, THURSDAY, { ignored });

describe("a priority in the title", () => {
  it.each([
    ["Appeler Paul p0", "Appeler Paul", "P0"],
    ["Appeler Paul P2", "Appeler Paul", "P2"],
    ["p1 appeler Paul", "appeler Paul", "P1"],
    ["P1 : appeler Paul", "appeler Paul", "P1"],
    ["Appeler p1 Paul", "Appeler Paul", "P1"],
    ["Appeler Paul (p1)", "Appeler Paul", "P1"],
    ["Appeler Paul, p1.", "Appeler Paul.", "P1"],
  ])("%s", (text, title, priority) => {
    expect(read(text)).toMatchObject({ title, priority, plannedOn: null });
  });

  it.each([
    "p1",
    "Appeler Paul p3",
    "Appeler Paul p10",
    "Ouvrir plan-p1 et p1.pdf",
    "Trier les P1",
    "Voiture garée au P2",
    "Choisir P1 ou P2",
    "Relire « Plan P1 »",
  ])("leaves alone: %s", (text) => {
    expect(read(text)).toEqual({
      title: text,
      plannedOn: null,
      dueOn: null,
      priority: null,
      matches: [],
    });
  });
});

describe("with a date", () => {
  it.each([
    ["Appeler Paul demain p1", "Appeler Paul", FRIDAY, null],
    ["Appeler Paul p1 demain", "Appeler Paul", FRIDAY, null],
    ["p1 demain, appeler Paul", "appeler Paul", FRIDAY, null],
    ["Appeler Paul le 15 p1", "Appeler Paul", FRIDAY, null],
    ["Devis p1 avant vendredi", "Devis", null, FRIDAY],
  ])("%s", (text, title, plannedOn, dueOn) => {
    const parsed = read(text);
    expect(parsed).toMatchObject({ title, plannedOn, dueOn, priority: "P1" });
    for (const { start, end, text: words } of parsed.matches) {
      expect(text.slice(start, end)).toBe(words);
    }
    expect(parsed.matches.map(({ start }) => start)).toEqual(
      parsed.matches.map(({ start }) => start).sort((a, b) => a - b),
    );
  });

  it("refuses the priority alone, whatever its case", () => {
    expect(read("Appeler Paul le 15 P1", ["p1"])).toMatchObject({
      title: "Appeler Paul P1",
      plannedOn: FRIDAY,
      priority: null,
    });
  });

  it("does not read two things in the same words", () => {
    const text = "Devis avant p1 vendredi";
    const { title, matches } = read(text);
    expect(matches).toHaveLength(1);
    expect(title).toBe("Devis avant p1");
  });
});
