import type { Client } from "pg";

/**
 * Writes the demo data and returns the number of rows inserted per table.
 * Must stay safe to run again: existing rows are left untouched. There is no
 * demo data yet: it reaches a device only through the sync (ticket #11).
 */
export async function seed(client: Client): Promise<Record<string, number>> {
  await client.query("select 1");
  return {};
}
