import type { Nodes } from "mdast";
import { expect, it } from "vitest";

import { parseNote } from "./parse-note";

/** The types of the blocks and signs of a note, without its texts. */
const shape = (note: string): string => {
  const draw = (node: Nodes): string => {
    const inside =
      "children" in node ? node.children.map(draw).filter(Boolean) : [];
    if (node.type === "text") return "";
    return inside.length > 0 ? `${node.type}(${inside.join(" ")})` : node.type;
  };
  return parseNote(note).children.map(draw).join(" ");
};

const links = (note: string) => {
  const found: string[] = [];
  const visit = (node: Nodes) => {
    if (node.type === "link") found.push(node.url);
    if ("children" in node) node.children.forEach(visit);
  };
  visit(parseNote(note));
  return found;
};

it.each([
  ["# Un\n###### Six", "heading heading"],
  ["**a** *b* ~~c~~ `d`", "paragraph(strong emphasis delete inlineCode)"],
  ["- a\n- b", "list(listItem(paragraph) listItem(paragraph))"],
  ["> a\n> b", "blockquote(paragraph)"],
  ["```\na\n```", "code"],
  ["a\n---\nb", "paragraph thematicBreak paragraph"],
])("reads the Markdown of %j", (note, expected) => {
  expect(shape(note)).toBe(expected);
});

it.each([
  "    en retrait",
  "Titre\n===",
  "<b>gras</b> <!-- rien -->",
  "<script>alert(1)</script>",
  "R&amp;D &copy;",
  "~10 min, ~20 €",
  "#courses",
  "un_nom_de_fichier",
  "2 * 3 * 4",
  "2*3*4 cm",
  "é*b*à",
  "__init__.py",
  "__a__ b",
  "\\\\serveur\\partage",
  "C:\\_dossier",
  "[a]: https",
])("keeps %j a text", (note) => {
  expect(shape(note)).toBe("paragraph");
});

it.each([
  ["https://example.com/_a_*b*_(c).", ["https://example.com/_a_*b*_(c)"]],
  ["**https://example.com/a**", ["https://example.com/a"]],
  ["[ici](https://example.com/a)", ["https://example.com/a"]],
  ["é\r\n\t- HTTPS://example.com/~~a~~", ["HTTPS://example.com/~~a~~"]],
  ["`https://example.com`", []],
  ["<https://example.com/a>", ["https://example.com/a"]],
])("reads the addresses of %j", (note, expected) => {
  expect(links(note)).toEqual(expected);
});
