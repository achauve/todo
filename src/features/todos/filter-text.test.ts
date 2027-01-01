import { expect, it } from "vitest";

import { NO_FILTER, type Filters } from "@/lib/filters";
import type { Priority } from "@/lib/model/schema";

import {
  leftText,
  maskedText,
  nothingText,
  stillLeftText,
} from "./filter-text";

const filters = (
  space: Filters["space"],
  ...priorities: Priority[]
): Filters => ({ space, priorities });
const masked = (applied: Filters, count: number, lateCount = 0) => ({
  count,
  lateCount,
  filters: applied,
});

it("says how many todos the filters hide, and how many are late", () => {
  expect(maskedText(masked(filters("pro"), 5, 1))).toBe(
    "5 todos Perso masqués par le filtre, dont 1 en retard.",
  );
  expect(maskedText(masked(filters("perso"), 1))).toBe(
    "1 todo Pro masqué par le filtre.",
  );
  expect(maskedText(masked(filters("all", "P0", "P1"), 10, 3))).toBe(
    "10 todos masqués par le filtre, dont 3 en retard.",
  );
  expect(maskedText(masked(filters("pro", "P0"), 10, 3))).toBe(
    "10 todos masqués par les filtres, dont 3 en retard.",
  );
  expect(maskedText(masked(filters("all", "P0", "P1", "P2"), 7))).toBe(
    "7 todos sans priorité masqués par le filtre.",
  );
  // With the space, some of them have a priority.
  expect(maskedText(masked(filters("pro", "P0", "P1", "P2"), 7))).toBe(
    "7 todos masqués par les filtres.",
  );
});

it("says the same as a sentence, under a title", () => {
  const sentence = { noun: "résultat", isSentence: true };
  expect(maskedText(masked(filters("pro"), 2), sentence)).toBe(
    "2 résultats en Perso sont masqués par le filtre.",
  );
  expect(maskedText(masked(filters("all", "P0"), 1, 1), sentence)).toBe(
    "1 résultat est masqué par le filtre, dont 1 en retard.",
  );
});

it("names the filters that leave a screen empty", () => {
  expect(nothingText(filters("perso"))).toBe("Rien en Perso");
  expect(nothingText(filters("perso", "P0", "P1"))).toBe(
    "Aucun P0 ni P1 en Perso",
  );
  expect(nothingText(filters("all", "P0", "P1", "P2"))).toBe(
    "Aucun todo avec priorité",
  );
  expect(nothingText(filters("pro", "P2"), "à venir")).toBe(
    "Aucun P2 à venir en Pro",
  );
});

it("says what the count of a project holds", () => {
  const all = filters("all", "P0", "P1", "P2");
  expect(leftText(NO_FILTER, 3)).toBe("3 à faire");
  expect(leftText(filters("pro", "P1"), 1)).toBe("1 P1 à faire");
  expect(leftText(filters("all", "P0", "P1"), 2)).toBe("2 P0 ou P1 à faire");
  expect(leftText(all, 3)).toBe("3 avec priorité");
  expect(stillLeftText(NO_FILTER, 0)).toBe("Rien à faire");
  expect(stillLeftText(NO_FILTER, 2)).toBe("2 todos encore à faire");
  expect(stillLeftText(filters("pro", "P0"), 0)).toBe("Aucun P0 à faire");
  expect(stillLeftText(filters("all", "P0"), 2)).toBe("2 P0 encore à faire");
  expect(stillLeftText(all, 1)).toBe("1 todo avec priorité encore à faire");
});
