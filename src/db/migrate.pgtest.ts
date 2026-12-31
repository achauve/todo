import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import { MigrationError, listMigrations, migrate } from "./migrate";
import { openTestDatabase, type TestDatabase } from "./testing";

let database: TestDatabase;
let dir: string;

beforeEach(async () => {
  database = await openTestDatabase();
  dir = await mkdtemp(path.join(tmpdir(), "todo-migrations-"));
});

afterEach(async () => {
  await database.close();
  await rm(dir, { recursive: true });
});

const write = (name: string, sql: string) =>
  writeFile(path.join(dir, name), sql);

async function recorded(): Promise<string[]> {
  const { rows } = await database.client.query<{ name: string }>(
    "select name from schema_migrations order by name",
  );
  return rows.map(({ name }) => name);
}

it("applies the migrations of the project, then has nothing left to do", async () => {
  const all = await listMigrations();
  expect(await migrate(database.client)).toEqual(all);
  expect(await migrate(database.client)).toEqual([]);
  expect(await recorded()).toEqual(all);
});

it("applies the pending migrations in the order of their names", async () => {
  await write("0002_fill.sql", "insert into example values (1)");
  await write("0001_create.sql", "create table example (id integer)");
  await write("README.md", "not a migration");
  expect(await migrate(database.client, dir)).toEqual([
    "0001_create.sql",
    "0002_fill.sql",
  ]);

  await write("0003_fill_again.sql", "insert into example values (2)");
  expect(await migrate(database.client, dir)).toEqual(["0003_fill_again.sql"]);
  const { rows } = await database.client.query("select id from example");
  expect(rows).toEqual([{ id: 1 }, { id: 2 }]);
});

it("undoes a migration that fails and keeps the ones before it", async () => {
  await write("0001_create.sql", "create table example (id integer)");
  await write(
    "0002_broken.sql",
    "insert into example values (1); select * from missing",
  );
  await expect(migrate(database.client, dir)).rejects.toThrow(MigrationError);
  expect(await recorded()).toEqual(["0001_create.sql"]);
  const { rows } = await database.client.query("select id from example");
  expect(rows).toEqual([]);
});
