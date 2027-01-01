import type { Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmStrikethrough } from "micromark-extension-gfm-strikethrough";
import type { Code, Extension, State, Tokenizer } from "micromark-util-types";

import { splitLinks } from "./note-links";

declare module "micromark-util-types" {
  interface TokenTypeMap {
    noteAddress: "noteAddress";
  }
}

/**
 * What a note written before the Markdown would be changed by: HTML stays the
 * text it is, as do an indented line, a line above `---`, « &amp; », and the
 * `\\` of a Windows path.
 */
const LEFT_AS_TYPED = [
  "autolink",
  "characterEscape",
  "characterReference",
  "codeIndented",
  "definition",
  "htmlFlow",
  "htmlText",
  "setextUnderline",
];

/**
 * The addresses of `splitLinks`, read before any other sign: those that
 * Markdown could see inside an address belong to it.
 */
function addresses(note: string): Extension {
  const ends = new Map<number, number>();
  let position = 0;
  for (const { text, href } of splitLinks(note)) {
    if (href !== undefined) ends.set(position, position + text.length);
    position += text.length;
  }
  const tokenize: Tokenizer = function (effects, ok, nok) {
    const offset = () => this.now().offset;
    let end: number | undefined;
    const inside: State = (code) => {
      if (offset() === end) {
        effects.exit("noteAddress");
        return ok(code);
      }
      effects.consume(code);
      return inside;
    };
    return (code) => {
      end = ends.get(offset());
      if (end === undefined) return nok(code);
      effects.enter("noteAddress");
      return inside(code);
    };
  };
  const construct = { name: "noteAddress", tokenize };
  const [upper, lower] = ["H", "h"].map((letter) => letter.charCodeAt(0));
  return { text: { [upper!]: construct, [lower!]: construct } };
}

const STAR = "*".charCodeAt(0);
const UNDERSCORE = "_".charCodeAt(0);

type PlainRun = (length: number, before: Code, after: Code) => boolean;

const WORD = /[\p{L}\p{N}]/u;
const isWord = (code: Code) =>
  code !== null && code > 0 && WORD.test(String.fromCodePoint(code));

/**
 * The signs that are part of a text: one `*` between two letters or digits
 * (« 2*3*4 cm »), and `__` anywhere (« __init__.py »).
 */
function plainSigns(): Extension {
  const construct = (sign: number, isPlain: PlainRun) => {
    const tokenize: Tokenizer = function (effects, ok, nok) {
      const before = this.previous;
      let length = 0;
      const inside: State = (code) => {
        if (code === sign) {
          effects.consume(code);
          length += 1;
          return inside;
        }
        effects.exit("data");
        return isPlain(length, before, code) ? ok(code) : nok(code);
      };
      return (code) => {
        effects.enter("data");
        return inside(code);
      };
    };
    return { name: "plainSigns", tokenize };
  };
  return {
    text: {
      [STAR]: construct(
        STAR,
        (length, before, after) =>
          length === 1 && isWord(before) && isWord(after),
      ),
      [UNDERSCORE]: construct(UNDERSCORE, (length) => length > 1),
    },
  };
}

/** Reads the Markdown of a note. The positions are those of its text. */
export const parseNote = (note: string): Root =>
  fromMarkdown(note, {
    extensions: [
      // « ~10 min, ~20 € » is not struck through: it takes two signs.
      gfmStrikethrough({ singleTilde: false }),
      addresses(note),
      plainSigns(),
      { disable: { null: LEFT_AS_TYPED } },
    ],
    mdastExtensions: [
      {
        enter: {
          strikethrough(token) {
            this.enter({ type: "delete", children: [] }, token);
          },
          noteAddress(token) {
            const value = this.sliceSerialize(token);
            this.enter(
              { type: "link", url: value, children: [{ type: "text", value }] },
              token,
            );
          },
        },
        exit: {
          strikethrough(token) {
            this.exit(token);
          },
          noteAddress(token) {
            this.exit(token);
          },
        },
      },
    ],
  });
