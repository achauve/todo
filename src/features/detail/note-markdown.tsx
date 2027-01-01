"use client";

import { Check } from "lucide-react";
import type { ListItem, Nodes, Parents } from "mdast";
import { Fragment, useMemo, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { NoteLink, shortAddress } from "./note-link";
import { parseNote } from "./parse-note";

/** Ticks or unticks the box that starts at `position` in the note. */
export type OnTask = (position: number, isDone: boolean) => void;

interface Context {
  note: string;
  onTask: OnTask;
}

/** Deeper, the note is shown as it is typed. */
const MAX_DEPTH = 24;

const HEADINGS = [
  ["h4", "text-lg/6 tracking-tight font-bold lg:text-base/5.5"],
  ["h5", "text-base/6 font-bold lg:text-[0.9375rem]/5.5"],
  ["h6", "text-sm/6 font-[650] text-muted-foreground lg:text-[0.8125rem]/5.5"],
] as const;

const startOf = (node: Nodes) => node.position?.start.offset ?? 0;

const sourceOf = (node: Nodes, note: string) =>
  note.slice(startOf(node), node.position?.end.offset);

const textOf = (node: Nodes): string =>
  "value" in node
    ? node.value
    : "children" in node
      ? node.children.map(textOf).join("")
      : node.type === "break"
        ? " "
        : "";

/** Only `http` and `https`, whatever the note says. */
function addressOf(url: string): string | null {
  if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) return null;
  return new URL(url).href;
}

/**
 * Each line of a text says where it is in the note, in `data-at`: pressed, the
 * note is written from there.
 */
function Lines({ text, at, note }: { text: string; at: number; note: string }) {
  let position = at;
  return text.split("\n").map((line, index) => {
    if (index > 0) position = note.indexOf("\n", position) + 1;
    return (
      <Fragment key={index}>
        {index > 0 && "\n"}
        <span data-at={position}>{line}</span>
      </Fragment>
    );
  });
}

/** What follows « [ ] » or « [x] » at the start of an item, or null. */
function taskOf(item: ListItem, note: string) {
  const [first, ...others] = item.children;
  if (first?.type !== "paragraph") return null;
  const [text, ...rest] = first.children;
  const at = startOf(first);
  const box = /^\[([ xX])\][ \t]+(?=\S)/.exec(note.slice(at));
  if (box === null || text?.type !== "text") return null;
  const label = {
    ...first,
    children: [withoutBox(text, box[0].length), ...rest],
  };
  return { at, isDone: box[1] !== " ", label, others };
}

function withoutBox(
  text: Extract<Nodes, { type: "text" }>,
  length: number,
): typeof text {
  return { ...text, value: text.value.slice(length) };
}

function Item({
  item,
  depth,
  context,
}: {
  item: ListItem;
  depth: number;
  context: Context;
}) {
  const task = taskOf(item, context.note);
  if (task === null) {
    return <li>{blocksOf(item, depth, context)}</li>;
  }
  const { at, isDone, label, others } = task;
  return (
    <li className="-ml-(--indent) flex list-none">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={textOf(label)}
        onClick={() => context.onTask(at, !isDone)}
        className="group/box -ml-3.25 grid size-11 flex-none cursor-pointer place-items-center rounded-md lg:-ml-1.5 lg:size-7"
      >
        <span
          className={cn(
            "grid size-4.5 place-items-center rounded-[3px] border lg:size-4",
            isDone
              ? "border-foreground bg-foreground text-background"
              : "border-input bg-background group-hover/box:bg-accent",
          )}
        >
          {isDone && (
            <Check aria-hidden="true" className="size-3 stroke-[3.5]" />
          )}
        </span>
      </button>
      <div className="min-w-0 flex-1 py-2.5 lg:py-[0.21875rem]">
        <div className={cn(isDone && "text-muted-foreground")}>
          {contentOf(label, depth, context)}
        </div>
        {others.map((child, index) => (
          <Node key={index} node={child} depth={depth + 1} context={context} />
        ))}
      </div>
    </li>
  );
}

const contentOf = (
  { children }: Parents,
  depth: number,
  context: Context,
): ReactNode =>
  children.map((child, index) => (
    <Node key={index} node={child} depth={depth + 1} context={context} />
  ));

/** The blocks of an item: its text takes no space of a paragraph. */
const blocksOf = (item: ListItem, depth: number, context: Context) =>
  item.children.map((child, index) => (
    <div key={index} className={cn(index > 0 && item.spread && "mt-2.5")}>
      {child.type === "paragraph" ? (
        contentOf(child, depth, context)
      ) : (
        <Node node={child} depth={depth + 1} context={context} />
      )}
    </div>
  ));

function Node({
  node,
  depth,
  context,
}: {
  node: Nodes;
  depth: number;
  context: Context;
}): ReactNode {
  const { note } = context;
  const asTyped = () => (
    <Lines text={sourceOf(node, note)} at={startOf(node)} note={note} />
  );
  if (depth > MAX_DEPTH) return asTyped();
  const content = () =>
    "children" in node ? contentOf(node, depth, context) : null;

  switch (node.type) {
    case "text":
      return <Lines text={node.value} at={startOf(node)} note={note} />;
    case "break":
      return "\n";
    case "paragraph":
      return <p>{content()}</p>;
    case "heading": {
      const [Tag, className] = HEADINGS[Math.min(node.depth, 3) - 1]!;
      return <Tag className={className}>{content()}</Tag>;
    }
    case "strong":
      return <strong className="font-bold">{content()}</strong>;
    case "emphasis":
      return <em>{content()}</em>;
    case "delete":
      return <del className="text-muted-foreground">{content()}</del>;
    case "inlineCode":
      return (
        <code
          data-at={startOf(node)}
          className="rounded-sm bg-secondary px-1 py-px font-mono text-[0.875em]/none"
        >
          {node.value}
        </code>
      );
    case "code": {
      const isFenced = note.indexOf("\n", startOf(node)) + 1;
      return (
        <pre
          tabIndex={0}
          className="overflow-x-auto rounded-md bg-secondary px-2.5 py-2 font-mono text-[0.875em]/5"
        >
          <code>
            <Lines text={node.value} at={isFenced} note={note} />
          </code>
        </pre>
      );
    }
    case "blockquote":
      return (
        <blockquote className="border-l-3 border-input pl-3 [&>*+*]:mt-2.5">
          {content()}
        </blockquote>
      );
    case "list": {
      const List = node.ordered ? "ol" : "ul";
      return (
        <List
          start={node.ordered ? (node.start ?? 1) : undefined}
          className={cn(
            "pl-(--indent) marker:text-muted-foreground marker:tabular-nums",
            // The lists in this one are closer to it.
            "[--indent:1.375rem] [&_ol]:[--indent:1.125rem] [&_ul]:[--indent:1.125rem]",
            "[&_ul]:list-[circle]",
            node.ordered ? "list-decimal" : "list-disc",
            node.spread && "[&>*+*]:mt-2.5",
          )}
        >
          {node.children.map((item, index) => (
            <Item key={index} item={item} depth={depth + 1} context={context} />
          ))}
        </List>
      );
    }
    case "link": {
      const href = addressOf(node.url);
      if (href === null) return asTyped();
      // An address inside the text of a link is a part of this text.
      const text = textOf(node);
      return (
        <NoteLink href={href}>
          {text === node.url || text === ""
            ? shortAddress(node.url)
            : node.children.map((child, index) =>
                child.type === "link" ? (
                  textOf(child)
                ) : (
                  <Node
                    key={index}
                    node={child}
                    depth={depth + 1}
                    context={context}
                  />
                ),
              )}
        </NoteLink>
      );
    }
    // Never loaded: the note would tell another site that it is read.
    case "image": {
      const href = addressOf(node.url);
      if (href === null) return asTyped();
      return (
        <NoteLink href={href}>{node.alt || shortAddress(node.url)}</NoteLink>
      );
    }
    case "thematicBreak":
      return <hr className="border-t border-input" />;
    default:
      return asTyped();
  }
}

/** The Markdown of a note, as React elements: no HTML is ever written. */
export function NoteMarkdown({
  note,
  onTask,
}: {
  note: string;
  onTask: OnTask;
}) {
  const root = useMemo(() => parseNote(note), [note]);
  return (
    <div className="whitespace-pre-line [&>*+*]:mt-2.5 [&>*+:is(h4,h5,h6,hr)]:mt-4 [&>:is(h4,h5,h6)+*]:mt-0.5 [&>hr+*]:mt-4">
      {contentOf(root, 0, { note, onTask })}
    </div>
  );
}
