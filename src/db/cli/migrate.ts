/**
 * `pnpm db:migrate`: applies the pending migrations, over the direct address of
 * the database (`requireDirectDatabaseUrl`).
 */
import { connect, requireDirectDatabaseUrl } from "../connection";
import { formatFailure } from "../failure";
import { migrate } from "../migrate";

async function main(): Promise<void> {
  const client = await connect(requireDirectDatabaseUrl());
  try {
    const applied = await migrate(client);
    console.log(
      applied.length === 0
        ? "Database is up to date."
        : `Applied ${applied.length} migration(s):\n${applied.map((name) => `  ${name}`).join("\n")}`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(formatFailure("Applying the migrations failed.", error));
  process.exitCode = 1;
});
