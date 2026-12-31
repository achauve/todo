import { connect } from "../db/connection";

/**
 * Opens the database once before the Postgres tests: when DATABASE_URL is
 * missing or wrong, the run stops on that error alone.
 */
export default async function setup(): Promise<void> {
  const client = await connect();
  await client.end();
}
