/** `pnpm db:seed`: writes the demo data to DATABASE_URL. */
import { connect } from "../connection";
import { formatFailure } from "../failure";
import { seed } from "../seed";

async function main(): Promise<void> {
  const client = await connect();
  try {
    const inserted = Object.entries(await seed(client));
    if (inserted.length === 0) console.log("No demo data to insert yet.");
    for (const [table, count] of inserted) {
      console.log(`${table}: ${count} row(s) inserted`);
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(formatFailure("Seeding the demo data failed.", error));
  process.exitCode = 1;
});
