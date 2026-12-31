import { expect, it } from "vitest";

import { archiveText, deleteText, summaryText } from "./project-text";

const counts = (open: number, waiting: number, done = 0) => ({
  open,
  waiting,
  done,
});

it.each([
  [counts(3, 1), "3 todos à faire, 1 en attente"],
  [counts(1, 0), "1 todo à faire"],
  [counts(0, 2), "2 todos en attente"],
  [counts(0, 0, 4), "Rien à faire"],
])("sums up %j", (value, text) => {
  expect(summaryText(value)).toBe(text);
});

it("asks before archiving only when something is left to do", () => {
  expect(archiveText(counts(3, 1))).toMatch(
    /^Il lui reste 3 todos à faire et 1 en attente\. Ils resteront visibles/,
  );
  expect(archiveText(counts(0, 1))).toMatch(
    /^Il lui reste 1 todo en attente\. Il restera visible/,
  );
  expect(archiveText(counts(0, 0, 4))).toBeNull();
});

it("says what becomes of the todos of a deleted project", () => {
  expect(deleteText(counts(3, 1, 2), "pro")).toBe(
    "Ses 6 todos ne sont pas supprimés. Ils restent en Pro, sans projet.",
  );
  expect(deleteText(counts(0, 0, 1), "perso")).toBe(
    "Son todo n’est pas supprimé. Il reste en Perso, sans projet.",
  );
  expect(deleteText(counts(0, 0), "pro")).toBe("Il ne contient aucun todo.");
});
