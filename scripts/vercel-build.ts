/**
 * Build command of Vercel (`buildCommand` of vercel.json). See
 * docs/deployment.md.
 *
 * In production: checks the environment variables, builds, then applies the
 * pending migrations. They come last so that a build that fails changes
 * nothing. Any failure fails the deployment, and the version online keeps
 * serving. In another Vercel environment: the build only, never a migration.
 * Without VERCEL_ENV nothing says which one it is: a production version would
 * go online on a database that was not migrated, so the deployment fails.
 */
import { spawnSync } from "node:child_process";

import { checkProductionEnvironment } from "@/deployment/production-env";

function run(...args: string[]): void {
  console.log(`\n$ pnpm ${args.join(" ")}`);
  const { status, error } = spawnSync("pnpm", args, { stdio: "inherit" });
  if (error !== undefined) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

const production = process.env.VERCEL_ENV === "production";
const pnpm = spawnSync("pnpm", ["--version"], { encoding: "utf8" });
console.log(
  `Node ${process.version}, pnpm ${pnpm.stdout?.trim() || "(not found)"}, environment: ${process.env.VERCEL_ENV ?? "none"}`,
);

if (!process.env.VERCEL_ENV) {
  console.error(
    "VERCEL_ENV is missing, nothing was built: enable access to System Environment Variables in the settings of the Vercel project. See docs/deployment.md.",
  );
  process.exit(1);
}

if (production) {
  const { problems, warnings } = checkProductionEnvironment(process.env);
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  if (problems.length > 0) {
    console.error(
      "The production environment is not ready, nothing was built:",
    );
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("See docs/deployment.md.");
    process.exit(1);
  }
  console.log("Production environment: complete.");
}

run("build");

if (production) run("db:migrate");
else console.log("\nNot a production deployment: no migration is applied.");
