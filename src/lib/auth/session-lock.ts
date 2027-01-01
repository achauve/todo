/**
 * Keeps a sign-out from meeting a sign-in, in every tab of this browser.
 *
 * They share one cookie: a sign-out sent, or answered, once a code has opened
 * a session would end that session instead of the one before. A browser lock
 * parts them; a tab that closes gives it back.
 */
const LOCK = "todo.session";

/** Missing from a page that is not secure, and from the tests. */
const browserLocks = (): LockManager | undefined => navigator.locks;

/**
 * Runs `close` alone. False, without running it, while another tab is closing
 * the session or signing in.
 */
export async function closeSessionAlone(
  close: () => Promise<boolean>,
): Promise<boolean> {
  const locks = browserLocks();
  if (locks === undefined) return close();
  return locks.request(LOCK, { ifAvailable: true }, (lock) =>
    lock === null ? false : close(),
  );
}

export interface SessionHold {
  /** No sign-out is under way any more, and none starts until `release`. */
  held: Promise<void>;
  release: () => void;
}

/** Several tabs may sign in at once: the lock is shared between them. */
export function holdSession(): SessionHold {
  const locks = browserLocks();
  if (locks === undefined) {
    return { held: Promise.resolve(), release: () => {} };
  }
  const givenUp = new AbortController();
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const held = new Promise<void>((resolve) => {
    locks
      .request(LOCK, { mode: "shared", signal: givenUp.signal }, () => {
        resolve();
        return released;
      })
      // Released before it was given.
      .catch(() => resolve());
  });
  return {
    held,
    release: () => {
      release();
      givenUp.abort();
    },
  };
}
