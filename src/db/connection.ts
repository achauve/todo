import { Client, types } from "pg";

// A `date` stays the text "YYYY-MM-DD". By default `pg` makes it an instant,
// at midnight in the time zone of the server, which can fall on another day.
types.setTypeParser(types.builtins.DATE, (value) => value);

/** The address of the database is missing. The message holds no value. */
export class DatabaseUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseUrlError";
  }
}

/**
 * Connection string of the Postgres database, from the environment. There is
 * no default: pointing at the wrong database must never happen by accident.
 */
export function requireDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const url = env.DATABASE_URL;
  if (!url) {
    throw new DatabaseUrlError(
      "DATABASE_URL is not set. Example: postgres://postgres@localhost:5432/todo (see README.md).",
    );
  }
  return url;
}

/** Opens a single connection to the database. The caller must `end()` it. */
export async function connect(url = requireDatabaseUrl()): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}
