import { expect, it } from "vitest";

import { findWords, searchable, wordsOf } from "./text-search";

const marked = (text: string, query: string) =>
  findWords(searchable(text), wordsOf(query)).map(({ start, end }) =>
    text.slice(start, end),
  );

it.each([
  ["Réunion d’équipe", "reunion", ["Réunion"]],
  ["Réunion d’équipe", "D'EQUIPE", ["d’équipe"]],
  ["Compte rendu, réunions", "réunion compte", ["Compte", "réunion"]],
  ["Une sœur", "soeur", ["sœur"]],
  ["Une sœur", "so", ["sœ"]],
  ["🎂 Fête".normalize("NFD"), "fete", ["Fête".normalize("NFD")]],
  ["banane", "ana nan", ["anan"]],
  ["Appeler Paul", "parasol", []],
  ["Appeler Paul", "  ", []],
])("finds in « %s » the words of « %s »", (text, query, found) => {
  expect(marked(text, query)).toEqual(found);
});
