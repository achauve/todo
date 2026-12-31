/**
 * What the commands of src/db/cli/ print when they fail: where the failure
 * comes from, never what it holds. The message and the detail of a database
 * error carry the offending value, and a connection error carries the host;
 * the output of a command ends up in the public logs of the CI.
 */
import { DatabaseUrlError, isConnectionLost } from "./connection";
import { MigrationError, MigrationHistoryError } from "./migrate";

const SAFE_FACTS = [
  "code",
  "table",
  "column",
  "constraint",
  "routine",
] as const;

export function formatFailure(heading: string, error: unknown): string {
  // Messages written here, without any value of the database.
  if (
    error instanceof DatabaseUrlError ||
    error instanceof MigrationHistoryError
  ) {
    return `${heading}\n  ${error.message}`;
  }
  if (error instanceof MigrationError) {
    return formatFailure(`${error.message}.`, error.cause);
  }
  const lines = [
    heading,
    `  error: ${error instanceof Error ? error.name : typeof error}`,
  ];
  if (isConnectionLost(error)) {
    lines.push(
      "  The connection to the database was cut. Run the command again: it goes on from the last migration recorded.",
    );
  }
  if (error instanceof Error) {
    const facts: Record<string, unknown> = { ...error };
    for (const name of SAFE_FACTS) {
      if (typeof facts[name] === "string") {
        lines.push(`  ${name}: ${facts[name]}`);
      }
    }
  }
  return lines.join("\n");
}
