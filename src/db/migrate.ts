import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Client } from "pg";

export const MIGRATIONS_DIR = fileURLToPath(
  new URL("./migrations", import.meta.url),
);

/**
 * A migration that failed. Its message holds only the name of the file (ours);
 * what the database said is in `cause` and is never printed whole: see
 * formatFailure.
 */
export class MigrationError extends Error {
  constructor(
    readonly migration: string,
    cause: unknown,
  ) {
    super(`Migration ${migration} failed`, { cause });
    this.name = "MigrationError";
  }
}

/**
 * The migrations recorded in the database do not fit the ones of the project:
 * nothing was applied. The message holds only names of migration files.
 */
export class MigrationHistoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MigrationHistoryError";
  }
}

/** Arbitrary key of the advisory lock that serialises concurrent runs. */
const MIGRATION_LOCK = 7_061_501;

/** Migration files of a directory, in the order they are applied. */
export async function listMigrations(dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = await readdir(dir);
  return files.filter((file) => file.endsWith(".sql")).sort();
}

/**
 * Returns the migrations left to apply. Refuses a database that has a
 * migration unknown here (the database of another application, or of a newer
 * branch), and a migration that would run after a later one: a new database
 * would follow another order.
 */
function pendingMigrations(all: string[], applied: string[]): string[] {
  const unknown = applied.filter((name) => !all.includes(name));
  if (unknown.length > 0) {
    throw new MigrationHistoryError(
      `The database has migrations that this project does not have: ${unknown.join(", ")}. DATABASE_URL may point at another application, or at a database migrated from another branch.`,
    );
  }
  const pending = all.filter((name) => !applied.includes(name));
  const last = [...applied].sort().at(-1);
  const late = pending.filter((name) => last !== undefined && name < last);
  if (late.length > 0) {
    throw new MigrationHistoryError(
      `Migrations come before ${last}, which is already applied: ${late.join(", ")}. Give them the next free number.`,
    );
  }
  return pending;
}

/**
 * Applies the migrations that have not run yet, each in its own transaction,
 * and records them in `schema_migrations`. Returns the names applied. Applies
 * none when the history does not fit (see pendingMigrations).
 * A migration file, once merged, is never edited: add a new one instead.
 */
export async function migrate(
  client: Client,
  dir = MIGRATIONS_DIR,
): Promise<string[]> {
  await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
  try {
    await client.query(`
      create table if not exists schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )
    `);
    const { rows } = await client.query<{ name: string }>(
      "select name from schema_migrations",
    );
    const pending = pendingMigrations(
      await listMigrations(dir),
      rows.map((row) => row.name),
    );

    const newlyApplied: string[] = [];
    for (const name of pending) {
      const sql = await readFile(path.join(dir, name), "utf8");
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (name) values ($1)", [
          name,
        ]);
        await client.query("commit");
      } catch (error) {
        // Fails when the connection is gone, and Postgres has then undone the
        // transaction itself: the first error is the one to tell.
        await client.query("rollback").catch(() => {});
        throw new MigrationError(name, error);
      }
      newlyApplied.push(name);
    }
    return newlyApplied;
  } finally {
    // Without a connection, Postgres has already released the lock.
    await client
      .query("select pg_advisory_unlock($1)", [MIGRATION_LOCK])
      .catch(() => {});
  }
}
