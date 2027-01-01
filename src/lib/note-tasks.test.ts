import { expect, it } from "vitest";

import { setTask } from "./note-tasks";

const SEEN = "Courses\n- [ ] Lait\n- [x] Pain\n- [ ] Sel";
const at = (line: string) => SEEN.indexOf(line) + 2;

it("changes the box, and nothing else", () => {
  expect(setTask(SEEN, SEEN, at("- [ ] Lait"), true)).toBe(
    "Courses\n- [x] Lait\n- [x] Pain\n- [ ] Sel",
  );
  expect(setTask(SEEN, SEEN, at("- [x] Pain"), false)).toBe(
    "Courses\n- [ ] Lait\n- [ ] Pain\n- [ ] Sel",
  );
});

it("keeps what was ticked just before, and a box ticked twice", () => {
  const stored = SEEN.replace("[ ] Lait", "[x] Lait");
  expect(setTask(stored, SEEN, at("- [ ] Sel"), true)).toBe(
    "Courses\n- [x] Lait\n- [x] Pain\n- [x] Sel",
  );
  expect(setTask(stored, SEEN, at("- [ ] Lait"), true)).toBe(stored);
});

it("finds the line again in a note the sync changed", () => {
  expect(
    setTask(`- [ ] Beurre\n${SEEN}\nFin`, SEEN, at("- [ ] Sel"), true),
  ).toBe("- [ ] Beurre\nCourses\n- [ ] Lait\n- [x] Pain\n- [x] Sel\nFin");
});

it.each([
  ["is gone", "Courses\n- [x] Pain"],
  ["was written again", SEEN.replace("Lait", "Lait entier")],
  ["is there twice", `${SEEN}\n- [x] Lait`],
  ["is in an empty note", ""],
])("ticks nothing when the line %s", (_, stored) => {
  expect(setTask(stored, SEEN, at("- [ ] Lait"), true)).toBeNull();
});

it("ticks nothing when the same line was there twice", () => {
  const seen = "- [ ] Lait\n- [ ] Lait";
  expect(setTask("- [ ] Lait", seen, 13, true)).toBeNull();
});
