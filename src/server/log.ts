import {
  sendFailure,
  type FailureReport,
} from "./observability/failure-report";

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

/** A request failed: its line in the log, and its error in Sentry. */
export function reportFailure(
  what: string,
  error: unknown,
  from: Pick<FailureReport, "route" | "device"> = {},
): void {
  logFailure(what, error);
  void sendFailure({ what, error, ...from });
}
