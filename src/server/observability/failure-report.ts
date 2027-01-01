/**
 * The one way from the server to Sentry: every route hands its failures over
 * here, next to the line of its log. The code of Sentry registers itself
 * (`./sentry`) when the environment gives a project address; without one,
 * nothing is loaded and nothing is sent.
 */
import { createHash } from "node:crypto";

export interface FailureReport {
  /** A sentence of the code, the same for the same cause: never a value. */
  what: string;
  /** Only its name, its codes and its stack are used, never its message. */
  error: unknown;
  route?: string;
  /** See `shortSessionId`. */
  device?: string;
}

/** The promise of the sending, when nothing else makes sure that it ends. */
export type FailureReporter = (report: FailureReport) => Promise<void> | void;

// On `globalThis`, not in this module: Next.js bundles `src/instrumentation.ts`
// and each route apart, and each has its own copy of this file.
const holder = globalThis as { todoFailureReporter?: FailureReporter };

export function setFailureReporter(reporter?: FailureReporter): void {
  holder.todoFailureReporter = reporter;
}

/** Never throws. A route does not wait for it. */
export async function sendFailure(report: FailureReport): Promise<void> {
  try {
    await holder.todoFailureReporter?.(report);
  } catch {
    // Reporting a failure is never a reason to fail.
  }
}

/** Names a signed-in browser: eight hexadecimal characters of a hash. */
export const shortSessionId = (id: string) =>
  createHash("sha256").update(`monitoring:${id}`).digest("hex").slice(0, 8);
