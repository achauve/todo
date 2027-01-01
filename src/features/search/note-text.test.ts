import type { Nodes } from "mdast";
import { expect, it } from "vitest";

import { parseNote } from "@/features/detail/parse-note";

import { noteText } from "./note-text";

const SAMPLES: [note: string, text: string][] = [
  ["# Comité\nRelire **avant _jeudi_**", "Comité Relire avant jeudi"],
  ["*provisoire*, ~~12~~ 14 `a_b.xlsx`", "provisoire, 12 14 a_b.xlsx"],
  ["- Lait\n  - Pain\n* Sel", "Lait Pain Sel"],
  ["> Cité\n> - encore", "Cité encore"],
  ["avant\n\n---\n\naprès", "avant après"],
  ["```js\nx = a * b * c\n```", "x = a * b * c"],
  ["[le dossier](https://example.com/a_(b))", "le dossier"],
  ["2 * 3 * 4 et un_nom_long, ~10 min", "2 * 3 * 4 et un_nom_long, ~10 min"],
  ["https://example.com/_a_/*b*", "https://example.com/_a_/*b*"],
  ["<b>gras</b> #courses", "<b>gras</b> #courses"],
];

it.each(SAMPLES)("leaves the signs of %j out", (note, text) => {
  expect(noteText(note)).toBe(text);
});

it("leaves out the boxes", () => {
  expect(noteText("- [ ] Lait\n- [x] Pain")).toBe("Lait Pain");
});

/** The two readings of a note stay the same. */
it.each(SAMPLES)("shows of %j what the detail does", (note, text) => {
  const textOf = (node: Nodes): string =>
    "value" in node
      ? node.value
      : "children" in node
        ? node.children
            .map(textOf)
            .join(
              node.type === "paragraph"
                ? ""
                : node.type === "root" ||
                    node.type === "list" ||
                    node.type === "listItem" ||
                    node.type === "blockquote"
                  ? " "
                  : "",
            )
        : " ";
  expect(textOf(parseNote(note)).replace(/\s+/g, " ").trim()).toBe(text);
});
