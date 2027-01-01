import type { FoundText } from "@/features/todos/todo-row";
import type { PlacedTodo } from "@/lib/local-db/reads";
import {
  findWords,
  searchable,
  wordsOf,
  type SearchableText,
} from "@/lib/text-search";

import { noteText } from "./note-text";

/** A todo whose texts are ready to be searched at each letter typed. */
export interface IndexedTodo {
  item: PlacedTodo;
  title: SearchableText;
  /** On one line, without the signs of the Markdown. */
  note: SearchableText;
}

export interface FoundTodo {
  item: PlacedTodo;
  found: FoundText;
}

export const indexTodos = (todos: readonly PlacedTodo[]): IndexedTodo[] =>
  todos.map((item) => ({
    item,
    title: searchable(item.todo.title),
    note: searchable(noteText(item.todo.note ?? "")),
  }));

const BEFORE = 40;
const LENGTH = 160;

/** The part of the note around `position`, cut between two words. */
function excerptAround(
  { text }: SearchableText,
  position: number,
  words: readonly string[],
) {
  let start = 0;
  // A short note is whole.
  if (text.length > LENGTH && position > BEFORE) {
    const space = text.indexOf(" ", position - BEFORE);
    start = space === -1 || space >= position ? position : space + 1;
  }
  let end = text.length;
  if (end - start > LENGTH) {
    const space = text.lastIndexOf(" ", start + LENGTH);
    end = space > position ? space : start + LENGTH;
  }
  const part = `${start > 0 ? "… " : ""}${text.slice(start, end)}${end < text.length ? " …" : ""}`;
  return { text: part, ranges: findWords(searchable(part), words) };
}

const nearestDate = ({ todo: { plannedOn, dueOn } }: PlacedTodo) =>
  [plannedOn, dueOn].filter((date) => date !== null).sort()[0] ?? "9999";

/**
 * The todos that hold every word of the query, in their title or their note.
 * Those to do come by their nearest date, those found by their title first;
 * the done ones, the latest first. A todo in `heldIds` was just ticked: it
 * keeps its place among those to do.
 */
export function findTodos(
  todos: readonly IndexedTodo[],
  query: string,
  heldIds: ReadonlySet<string>,
): { open: FoundTodo[]; done: FoundTodo[] } {
  const words = wordsOf(query);
  if (words.length === 0) return { open: [], done: [] };
  const results = todos.flatMap(({ item, title, note }) => {
    const others = words.filter((word) => !title.folded.includes(word));
    if (!others.every((word) => note.folded.includes(word))) return [];
    const first = findWords(note, others)[0];
    return [
      {
        item,
        found: {
          title: findWords(title, words),
          excerpt:
            first === undefined
              ? null
              : excerptAround(note, first.start, words),
        },
      },
    ];
  });
  const isDone = ({ item: { todo } }: FoundTodo) =>
    todo.status === "done" && !heldIds.has(todo.id);
  const byId = (a: FoundTodo, b: FoundTodo) =>
    a.item.todo.id.localeCompare(b.item.todo.id);
  return {
    open: results
      .filter((result) => !isDone(result))
      .sort(
        (a, b) =>
          Number(a.found.excerpt !== null) - Number(b.found.excerpt !== null) ||
          nearestDate(a.item).localeCompare(nearestDate(b.item)) ||
          b.item.todo.notedAt.localeCompare(a.item.todo.notedAt) ||
          byId(a, b),
      ),
    done: results
      .filter(isDone)
      .sort(
        (a, b) =>
          b.item.todo.statusAt.localeCompare(a.item.todo.statusAt) ||
          byId(a, b),
      ),
  };
}
