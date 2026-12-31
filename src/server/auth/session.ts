/**
 * Single guard of everything the server reads or writes: every such route
 * goes through `requireSession` first.
 *
 * A session is a random token in an HttpOnly cookie; the server keeps its
 * hash (`auth_sessions`). It lasts 90 days from the last use and six months
 * at most, and ends when the person signs out, when the same browser signs in
 * again, when it is disconnected from another device, and when the address or
 * the secret of the environment changes.
 */
import type { ClientBase } from "pg";

import { inPoolTransaction, inTransaction } from "@/db/bounded";
import { AUTH_ERRORS } from "@/lib/auth/protocol";
import { answer } from "@/server/http";

import { readAccount, type Account } from "./config";
import { readSessionToken, sessionCookie, sessionEnd } from "./cookies";
import { describeDevice } from "./device";
import { endSession, findSession, renewSession } from "./store";
import { hashToken } from "./tokens";

export interface Session {
  /** Identifier of the session: one per signed-in browser. */
  id: string;
  accountId: string;
}

export class UnauthenticatedError extends Error {
  /**
   * True only for a session disconnected from another device: the device
   * empties itself. Any other refusal locks it, and loses nothing.
   */
  readonly wipe: boolean;

  constructor({ wipe = false }: { wipe?: boolean } = {}) {
    super("No valid session");
    this.name = "UnauthenticatedError";
    this.wipe = wipe;
  }
}

/** The session holds, and has made as many calls as a minute allows. */
export class TooManyCallsError extends Error {
  constructor(
    /** Seconds before the next call may go. */
    readonly retryAfter: number,
  ) {
    super("Too many calls");
    this.name = "TooManyCallsError";
  }
}

/**
 * Calls a session may make in a minute, well above what a device needs: a
 * long queue sent at once, then a sync after every gesture.
 */
export const CALLS_PER_MINUTE = { push: 120, pull: 240 } as const;

/**
 * The answer of every route to a request the guard refused, or null for any
 * other error, which is not a refusal: the route then answers that it is
 * unavailable, and no device locks.
 */
export function refusedSession(error: unknown): Response | null {
  if (error instanceof UnauthenticatedError) {
    return answer(401, {
      error: AUTH_ERRORS.unauthenticated,
      ...(error.wipe ? { wipe: true } : {}),
    });
  }
  if (error instanceof TooManyCallsError) {
    return answer(
      429,
      { error: AUTH_ERRORS.tooManyRequests, retryAfter: error.retryAfter },
      { "Retry-After": String(error.retryAfter) },
    );
  }
  return null;
}

/** A session is renewed at most once an hour: a sync runs every 30 s. */
const RENEWAL_STEP_MS = 60 * 60 * 1000;

type Db = Pick<ClientBase, "query">;

export interface GuardOptions {
  /** The database of the tests; by default, a connection of the pool. */
  db?: Db;
  now?: Date;
  account?: Account;
  /** The route to count the call for; none for those with no pace. */
  counts?: keyof typeof CALLS_PER_MINUTE;
}

/**
 * Returns the session of the request, or throws `UnauthenticatedError`, or
 * `TooManyCallsError` for a session that holds (`refusedSession` answers
 * both). It works in a transaction of its own, before the one of the route.
 */
export async function requireSession(
  request: Request,
  options: GuardOptions = {},
): Promise<Session> {
  const token = readSessionToken(request);
  if (token === null) throw new UnauthenticatedError();

  const check = (db: Db) => checkSession(db, request, token, options);
  const checked = await (options.db === undefined
    ? inPoolTransaction(check)
    : inTransaction(options.db, check));
  if (checked instanceof Error) throw checked;
  return checked;
}

/**
 * The session of a token, or why it is refused: given back rather than
 * thrown, which would undo what was written on the way (the end of a session,
 * the count of a call).
 */
async function checkSession(
  db: Db,
  request: Request,
  token: string,
  options: GuardOptions,
): Promise<Session | UnauthenticatedError | TooManyCallsError> {
  const now = options.now ?? new Date();
  const { counts } = options;
  const session = await findSession(
    db,
    hashToken(token),
    now,
    counts && { route: counts, perMinute: CALLS_PER_MINUTE[counts] },
  );
  if (session === null) return new UnauthenticatedError();
  if (session.wipeRequested) return new UnauthenticatedError({ wipe: true });

  // Six months after the sign-in, whatever the end the row states.
  const expiresAt = sessionEnd(session.createdAt, now);
  if (expiresAt <= now) return new UnauthenticatedError();

  // The address or the secret changed: the session ends for good, it does not
  // come back with them.
  const account = options.account ?? readAccount();
  if (session.accountId !== account.id) {
    await endSession(db, session.id, now);
    return new UnauthenticatedError();
  }

  // After every reason to refuse the session itself: a device that must lock
  // or empty itself is always told so.
  if (session.retryAfter > 0) return new TooManyCallsError(session.retryAfter);

  // On the last use, not on the end: near the six months, the end no longer
  // moves, and the last use still has to be noted.
  if (now.getTime() - session.lastSeenAt.getTime() >= RENEWAL_STEP_MS) {
    await renewSession(db, {
      id: session.id,
      now,
      expiresAt,
      device: describeDevice(request),
    });
  }
  return { id: session.id, accountId: account.id };
}

/**
 * Set-Cookie header that gives the browser 90 more days, for a request that
 * carried a session the guard accepted. Null without one.
 */
export function renewedSessionCookie(request: Request): string | null {
  const token = readSessionToken(request);
  return token === null ? null : sessionCookie(token);
}
