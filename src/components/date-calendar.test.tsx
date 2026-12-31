import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import type { CivilDate } from "@/lib/model/civil-date";

import { DateCalendar } from "./date-calendar";

const THURSDAY = "2027-01-14";

function show(value: CivilDate | null = null) {
  const onSelect = vi.fn();
  render(
    <DateCalendar
      value={value}
      today={THURSDAY}
      onSelect={onSelect}
      autoFocus
    />,
  );
  return onSelect;
}
const day = (name: string) => screen.getByRole("button", { name });

it("opens on today, or on the month of the day chosen", () => {
  show();
  expect(day("jeudi 14 janvier")).toHaveFocus();
  expect(day("mercredi 13 janvier")).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Mois précédent" }),
  ).toBeDisabled();
});

it("marks the day chosen", () => {
  show("2028-02-29");
  expect(day("mardi 29 février 2028")).toHaveAttribute("aria-pressed", "true");
  expect(day("mardi 29 février 2028")).toHaveFocus();
});

it("gives the day pressed", () => {
  const onSelect = show();
  fireEvent.click(screen.getByRole("button", { name: "Mois suivant" }));
  fireEvent.click(day("lundi 1er février"));
  expect(onSelect).toHaveBeenCalledWith("2027-02-01");
});

it("moves with the keyboard across the months, never before today", () => {
  show("2027-01-29");
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement!, { key });
  press("ArrowDown");
  expect(day("vendredi 5 février")).toHaveFocus();
  press("ArrowRight");
  expect(day("samedi 6 février")).toHaveFocus();
  press("PageUp");
  press("ArrowUp");
  expect(day("jeudi 14 janvier")).toHaveFocus();
});
