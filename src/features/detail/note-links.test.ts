import { expect, it } from "vitest";

import { splitLinks } from "./note-links";

const links = (note: string) =>
  splitLinks(note).flatMap(({ href }) => (href === undefined ? [] : [href]));

it.each([
  ["Voir https://example.com/a.", ["https://example.com/a"]],
  ["(voir https://example.com/a)", ["https://example.com/a"]],
  ["https://example.com/a_(b)", ["https://example.com/a_(b)"]],
  ["« https://example.com/a?b=c&d#e »", ["https://example.com/a?b=c&d#e"]],
  [
    "http://a.example\nHTTPS://b.example, puis",
    ["http://a.example/", "https://b.example/"],
  ],
])("finds the addresses of %j", (note, expected) => {
  expect(links(note)).toEqual(expected);
});

it.each([
  "javascript:alert(1)",
  "data:text/html,x",
  "file:///etc/hosts",
  "docs.example.com",
  "https://",
  "camille@example.test",
])("makes no link of %s", (note) => {
  expect(links(note)).toEqual([]);
});

it("loses nothing of the note", () => {
  const note = "Avant https://example.com/a, https://\n\naprès.";
  expect(
    splitLinks(note)
      .map(({ text }) => text)
      .join(""),
  ).toBe(note);
});
