/**
 * Runs `work` once, inside `observe` when it takes it. Whatever becomes of the
 * observation, the work is done, and its result or its error is the one given.
 */
export function observed<T>(
  observe: (run: () => Promise<T>) => unknown,
  work: () => Promise<T>,
): Promise<T> {
  let running: Promise<T> | undefined;
  const run = () => (running ??= (async () => work())());
  try {
    Promise.resolve(observe(run)).catch(() => {});
  } catch {
    // Nothing is observed.
  }
  return run();
}
