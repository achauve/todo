/** Runs on the server as it starts (Next.js). */
import type { Instrumentation } from "next";

/** Starts Sentry, when the environment gives a project address. */
export async function register(): Promise<void> {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (process.env.NEXT_RUNTIME !== "nodejs" || !dsn) return;
  try {
    const { startServerMonitoring } =
      await import("./server/observability/sentry");
    startServerMonitoring(dsn);
  } catch {
    // The server starts all the same.
    console.error("Sentry could not start: the errors are only logged");
  }
}

/**
 * An error that no route caught. Next.js has logged it, and hands over the
 * request too: nothing is taken from it.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  { routePath },
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { sendFailure } = await import("./server/observability/failure-report");
  await sendFailure({
    what: "The server failed on a request",
    error,
    route: routePath,
  });
};
