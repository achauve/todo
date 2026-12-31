/**
 * What the server logs of an error: its name and, for Postgres or the
 * network, its code. Never its message, which can hold a value or an address.
 */
export function logFailure(what: string, error: unknown): void {
  const name = error instanceof Error ? error.name : typeof error;
  const code =
    error instanceof Error && "code" in error && typeof error.code === "string"
      ? ` ${error.code}`
      : "";
  console.error(`${what} (${name}${code})`);
}
