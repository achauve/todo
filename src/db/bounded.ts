/**
 * How long the server lets the database work for a request.
 *
 * The limits are set with `set local`, in the transaction they bound: they
 * end with it. Nothing else would do with the pooler of the host (PgBouncer in
 * transaction mode), which hands the same connection to someone else after
 * each transaction: a plain `set` would follow it there.
 *
 * Past a limit, Postgres cancels the statement and the transaction is undone:
 * the route answers that it is unavailable, and a device tries again.
 */
import type { ClientBase, PoolClient } from "pg";

import { queryText } from "@/lib/monitoring/scrub-telemetry";
import { describeSpan, inSpan } from "@/server/observability/telemetry";

import { getPool } from "./pool";

type Db = Pick<ClientBase, "query">;

/**
 * The longest a statement may take, waiting for a lock included. All of them
 * read or write a few rows by an index: it is reached only when something is
 * wrong.
 */
export const STATEMENT_TIMEOUT_MS = 5_000;
/**
 * The longest a transaction may stay open with nothing to do: a function the
 * host froze or stopped would keep its locks otherwise.
 */
export const IDLE_TRANSACTION_TIMEOUT_MS = 10_000;

/**
 * The same connection, each query a step of the trace of the request: its text
 * as the code wrote it, and how many rows it gave. Never its values.
 */
const observedDb = (db: Db): Db => ({
  query: ((text: string, values?: unknown[]) =>
    inSpan({ name: queryText(text), op: "db" }, async () => {
      const result = await db.query(text, values);
      describeSpan({
        "db.response.returned_rows": result.rowCount ?? undefined,
      });
      return result;
    })) as Db["query"],
});

/** A connection of the pool, to be given back with `release`. */
export const takeConnection = (): Promise<PoolClient> =>
  inSpan({ name: "connect", op: "db" }, () => getPool().connect());

/**
 * Begins a bounded transaction, in one round trip. `set` takes no parameter:
 * the values are the constants above, never an input.
 */
async function beginBounded(db: Db): Promise<void> {
  await db.query(
    [
      "begin",
      `set local statement_timeout = ${STATEMENT_TIMEOUT_MS}`,
      `set local idle_in_transaction_session_timeout = ${IDLE_TRANSACTION_TIMEOUT_MS}`,
    ].join("; "),
  );
}

/**
 * Runs some work in one bounded transaction: kept when it returns, undone when
 * it throws. What must be kept whatever comes next (a try of a code that is
 * spent) goes in a transaction of its own.
 */
export async function inTransaction<T>(
  connection: Db,
  run: (db: Db) => Promise<T>,
): Promise<T> {
  const db = observedDb(connection);
  await beginBounded(db);
  let result: T;
  try {
    result = await run(db);
    await db.query("commit");
  } catch (error) {
    // On a connection that is lost, the first error is the one to tell.
    await db.query("rollback").catch(() => {});
    throw error;
  }
  return result;
}

/** The same, on a connection taken from the pool for it. */
export async function inPoolTransaction<T>(
  run: (db: Db) => Promise<T>,
): Promise<T> {
  const client = await takeConnection();
  try {
    return await inTransaction(client, run);
  } finally {
    client.release();
  }
}
