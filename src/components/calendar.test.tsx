import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { Calendar } from "./calendar";

const TODAY = "2027-01-14";
const day = (name: string) => screen.getByRole("button", { name });

it("shows the month of the value, and gives the day chosen", () => {
  const onSelect = vi.fn();
  render(<Calendar today={TODAY} value="2027-02-05" onSelect={onSelect} />);
  expect(screen.getByText("février 2027")).toBeVisible();
  expect(day("vendredi 5 février")).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(day("dimanche 28 février"));
  expect(onSelect).toHaveBeenCalledWith("2027-02-28");
  expect(screen.queryByRole("button", { name: /29 février/ })).toBeNull();
});

it("goes from day to day with the keyboard, across months", () => {
  render(<Calendar today={TODAY} value={null} autoFocus onSelect={vi.fn()} />);
  expect(day("jeudi 14 janvier")).toHaveFocus();
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement!, { key });
  press("ArrowDown");
  expect(day("jeudi 21 janvier")).toHaveFocus();
  press("Home");
  expect(day("lundi 18 janvier")).toHaveFocus();
  press("PageUp");
  expect(day("vendredi 18 décembre 2026")).toHaveFocus();
  expect(
    screen.getAllByRole("button").filter(({ tabIndex }) => tabIndex === 0),
  ).toHaveLength(3);
});

it("offers no day before the first one allowed", () => {
  render(
    <Calendar today={TODAY} value={null} min={TODAY} onSelect={vi.fn()} />,
  );
  expect(day("mercredi 13 janvier")).toBeDisabled();
  expect(day("Mois précédent")).toBeDisabled();
  day("jeudi 14 janvier").focus();
  fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
  expect(day("jeudi 14 janvier")).toHaveFocus();
  fireEvent.click(day("Mois suivant"));
  expect(day("Mois précédent")).toBeEnabled();
  fireEvent.click(day("Mois précédent"));
  expect(day("jeudi 14 janvier")).toHaveAttribute("tabindex", "0");
});
