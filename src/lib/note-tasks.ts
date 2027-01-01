/** The boxes of a note, « [ ] » or « [x] », in the text as it is typed. */

const BOX = /\[[ xX]\]/g;

const unticked = (text: string) => text.replace(BOX, "[ ]");

/** Where `line` starts in `text`, when it is there only once. */
function positionOfLine(text: string, line: string): number | null {
  const starts: number[] = [];
  let start = 0;
  for (const other of text.split("\n")) {
    if (other === line) starts.push(start);
    start += other.length + 1;
  }
  return starts.length === 1 ? starts[0]! : null;
}

/**
 * Ticks or unticks the box that starts at `position` in `seen`, the note on
 * the screen, and changes nothing else of `stored`. The sync may have changed
 * the note since: the box is then found by its line, and null is returned when
 * it cannot be told from another one.
 */
export function setTask(
  stored: string,
  seen: string,
  position: number,
  isDone: boolean,
): string | null {
  const before = unticked(seen);
  const now = unticked(stored);
  let found = position;
  if (now !== before) {
    const start = before.lastIndexOf("\n", position - 1) + 1;
    const end = before.indexOf("\n", position);
    const line = before.slice(start, end === -1 ? undefined : end);
    const target = positionOfLine(now, line);
    if (target === null || positionOfLine(before, line) === null) return null;
    found = target + position - start;
  }
  return `${stored.slice(0, found)}${isDone ? "[x]" : "[ ]"}${stored.slice(found + 3)}`;
}
