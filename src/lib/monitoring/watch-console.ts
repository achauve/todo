/**
 * The console of the device, as logs. The application says there what went
 * wrong without an error page.
 */
import { consoleMessage } from "./scrub-telemetry";

export type LogLevel = "info" | "warn" | "error";

const LEVELS = {
  log: "info",
  info: "info",
  warn: "warn",
  error: "error",
} as const satisfies Record<string, LogLevel>;

/** Hands over each call of the console, cleaned. Returns how to stop. */
export function watchConsole(
  send: (level: LogLevel, message: string) => void,
  target: Pick<Console, keyof typeof LEVELS> = console,
): () => void {
  const undo = Object.entries(LEVELS).map(([name, level]) => {
    const method = name as keyof typeof LEVELS;
    const original = target[method];
    target[method] = (...args: unknown[]) => {
      original.apply(target, args);
      try {
        send(level, consoleMessage(args));
      } catch {
        // The console works as it did.
      }
    };
    return () => {
      target[method] = original;
    };
  });
  return () => undo.forEach((restore) => restore());
}
