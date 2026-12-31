import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  CASES,
  ORIGINAL,
  PROJECT,
  sampleProject,
  sampleTodo,
} from "@/lib/model/samples";
import {
  SERVER_ONLY_COLUMNS,
  TABLE_NAMES,
  allColumns,
  toSqlName,
  type ColumnType,
  type TableName,
} from "@/lib/model/tables";

import { migrate } from "./migrate";
import { openTestDatabase, type TestDatabase } from "./testing";

const POSTGRES_TYPES: Record<ColumnType, string> = {
  uuid: "uuid",
  text: "text",
  boolean: "boolean",
  date: "date",
  timestamp: "timestamp with time zone",
  bigint: "bigint",
};

const SAMPLES = { projects: sampleProject, todos: sampleTodo };

let database: TestDatabase;
const query = <Row extends Record<string, unknown>>(
  sql: string,
  values?: unknown[],
) => database.client.query<Row>(sql, values);

/** Inserts a row as the server will: without the columns it sets itself. */
async function insert(table: TableName, row: object): Promise<void> {
  const sent = Object.entries(row).filter(
    ([name]) => !SERVER_ONLY_COLUMNS.includes(name),
  );
  await query(
    `insert into ${table} (${sent.map(([name]) => toSqlName(name)).join(", ")})
     values (${sent.map((_, index) => `$${index + 1}`).join(", ")})`,
    sent.map(([, value]) => value),
  );
}

beforeAll(async () => {
  database = await openTestDatabase();
  await migrate(database.client);
  await insert("projects", sampleProject({ id: PROJECT }));
  await insert("todos", sampleTodo({ id: ORIGINAL.todos }));
});

afterAll(async () => {
  await database.close();
});

describe("Postgres and the catalogue", () => {
  // But for the tables of the server alone, which no device ever holds.
  it("have the same tables", async () => {
    const { rows } = await query<{ name: string }>(
      `select table_name as name from information_schema.tables
       where table_schema = current_schema()
         and table_name <> 'schema_migrations'
         and table_name not like 'auth\\_%'
         and table_name not like 'sync\\_%'`,
    );
    expect(rows.map(({ name }) => name).sort()).toEqual(
      [...TABLE_NAMES].sort(),
    );
  });

  it.each(TABLE_NAMES)("%s: have the same columns", async (table) => {
    const { rows } = await query<{ name: string; type: string }>(
      `select column_name as name,
         data_type || case is_nullable when 'YES' then ' null' else '' end as type
       from information_schema.columns
       where table_schema = current_schema() and table_name = $1`,
      [table],
    );
    expect(Object.fromEntries(rows.map(({ name, type }) => [name, type]))) //
      .toEqual(
        Object.fromEntries(
          Object.entries(allColumns(table)).map(([name, column]) => [
            toSqlName(name),
            POSTGRES_TYPES[column.type] + (column.nullable ? " null" : ""),
          ]),
        ),
      );
  });

  it.each(TABLE_NAMES)("%s: have the same references", async (table) => {
    const { rows } = await query<{ name: string; target: string }>(
      `select attname as name, confrelid::regclass::text as target
       from pg_constraint
       join pg_attribute on attrelid = conrelid and attnum = any (conkey)
       where contype = 'f' and conrelid = $1::regclass`,
      [table],
    );
    const expected: Record<string, string> = { conflict_of: table };
    for (const [name, { references }] of Object.entries(allColumns(table))) {
      if (references !== undefined) expected[toSqlName(name)] = references;
    }
    expect(
      Object.fromEntries(rows.map(({ name, target }) => [name, target])),
    ).toEqual(expected);
  });
});

describe("Postgres and the Zod schemas", () => {
  // The same cases as in src/lib/model/tables.test.ts, with the same verdict.
  it.each(CASES)("$table: $name (valid: $valid)", async (example) => {
    const row = { ...SAMPLES[example.table](), ...example.changes };
    await query("begin");
    try {
      const inserted = insert(example.table, row);
      if (example.valid) await inserted;
      // Class 22: a value its type refuses. Class 23: a broken constraint.
      else {
        await expect(inserted).rejects.toMatchObject({
          code: expect.stringMatching(/^2[23]/),
        });
      }
    } finally {
      await query("rollback");
    }
  });
});

describe("sync columns", () => {
  it.each(TABLE_NAMES)("%s: are set at every write", async (table) => {
    const row = SAMPLES[table]();
    await insert(table, row);
    const read = async () => {
      const { rows } = await query<{ version: string; dated: boolean }>(
        `select server_version as version,
           created_at is not null and updated_at is not null as dated
         from ${table} where id = $1`,
        [row.id],
      );
      return rows[0]!;
    };
    const created = await read();
    await query(`update ${table} set deleted_at = now() where id = $1`, [
      row.id,
    ]);
    const updated = await read();
    expect(created.dated).toBe(true);
    expect(Number(updated.version)).toBeGreaterThan(Number(created.version));
  });

  it("let a todo arrive before its project in one transaction", async () => {
    const project = sampleProject();
    await query("begin");
    await insert("todos", sampleTodo({ space: null, projectId: project.id }));
    await insert("projects", project);
    await query("commit");

    await query("begin");
    await insert(
      "todos",
      sampleTodo({ space: null, projectId: sampleProject().id }),
    );
    await expect(query("commit")).rejects.toMatchObject({ code: "23503" });
  });
});

describe("days without time", () => {
  it.each(["Pacific/Kiritimati", "Pacific/Pago_Pago"])(
    "come back as they were written, with a database in %s",
    async (timeZone) => {
      const todo = sampleTodo({ plannedOn: "2027-03-28", dueOn: "2027-10-31" });
      await query(`set time zone '${timeZone}'`);
      try {
        await insert("todos", todo);
        const { rows } = await query(
          "select planned_on, due_on from todos where id = $1",
          [todo.id],
        );
        expect(rows).toEqual([
          { planned_on: "2027-03-28", due_on: "2027-10-31" },
        ]);
      } finally {
        await query("reset time zone");
      }
    },
  );
});
