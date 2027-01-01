import { describe, expect, it } from "vitest";

import { CASES, sampleProject, sampleTodo } from "./samples";
import { ROW_SCHEMAS } from "./schema";
import {
  SERVER_ONLY_COLUMNS,
  TABLES,
  TABLE_NAMES,
  allColumns,
  type ColumnDef,
  type ColumnType,
} from "./tables";

const SAMPLES = { projects: sampleProject, todos: sampleTodo };

type Shape = Record<
  string,
  { safeParse: (value: unknown) => { success: boolean } }
>;

/** A value of each type; the text one is free text or one of a closed list. */
const VALUES: Record<ColumnType, unknown[]> = {
  uuid: ["11111111-1111-4111-8111-111111111111"],
  text: ["Some text", "pro", "open", "edit", "P0"],
  boolean: [true],
  date: ["2026-12-31"],
  timestamp: ["2026-12-31T18:42:00.000Z"],
  bigint: [12],
};

describe.each(TABLE_NAMES)("%s: catalogue and Zod schema", (table) => {
  const shape: Shape = ROW_SCHEMAS[table].shape;
  const columns = Object.entries(allColumns(table));

  it("have the same columns", () => {
    expect(Object.keys(shape).sort()).toEqual(
      columns.map(([name]) => name).sort(),
    );
  });

  it.each(columns)("agree on the type of %s", (name, column) => {
    const accepts = (value: unknown) => shape[name]!.safeParse(value).success;
    expect(VALUES[column.type].some(accepts)).toBe(true);
    if (column.type !== "text") {
      for (const [type, values] of Object.entries(VALUES)) {
        if (type !== column.type) expect(values.some(accepts)).toBe(false);
      }
    }
    // The columns of the server are null until the first synchronisation.
    expect(accepts(null)).toBe(
      column.nullable || SERVER_ONLY_COLUMNS.includes(name),
    );
  });
});

describe("Zod schemas", () => {
  it.each(CASES)("$table: $name (valid: $valid)", (example) => {
    const row = { ...SAMPLES[example.table](), ...example.changes };
    expect(ROW_SCHEMAS[example.table].safeParse(row).success).toBe(
      example.valid,
    );
  });

  it("trim the titles", () => {
    const row = sampleTodo({ title: "  Appeler Paul " });
    expect(ROW_SCHEMAS.todos.parse(row).title).toBe("Appeler Paul");
  });
});

describe("catalogue", () => {
  it("lists a table after the ones it references", () => {
    const seen: string[] = [];
    for (const table of TABLE_NAMES) {
      const columns: Record<string, ColumnDef> = TABLES[table].columns;
      for (const { references } of Object.values(columns)) {
        if (references !== undefined) expect(seen).toContain(references);
      }
      seen.push(table);
    }
  });

  it("holds the space and the project of a todo as one value", () => {
    // Settled apart by the sync, they could give a todo both, or neither.
    const together = Object.entries(allColumns("todos"))
      .filter(([, column]) => column.together !== undefined)
      .map(([name, column]) => [name, column.together]);
    expect(together).toEqual([
      ["space", "place"],
      ["projectId", "place"],
    ]);
  });

  it("gives every last-gesture column the time of its gesture", () => {
    for (const table of TABLE_NAMES) {
      const columns = allColumns(table);
      for (const [name, column] of Object.entries(columns)) {
        const isGesture = column.conflict === "last-gesture-wins";
        expect(column.gestureTime !== undefined, name).toBe(isGesture);
        if (isGesture) {
          expect(columns[column.gestureTime!]?.type, name).toBe("timestamp");
        }
      }
    }
  });
});
