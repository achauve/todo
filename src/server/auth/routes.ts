/**
 * The three sign-in routes, as functions of a request:
 *   - request: an address asks for an email with a code;
 *   - verify: the code opens a session;
 *   - sign out: the session ends, on the server too.
 * Nothing tells the address of the account from any other: the same pace,
 * counted before the address is looked at; the same answer; a challenge all
 * the same, whose code is never sent, so that its tries run out like those of
 * a wrong code; and the email leaves after the answer, so that its time says
 * nothing either.
 */
import { randomUUID } from "node:crypto";

import { after } from "next/server";

import type { ClientBase } from "pg";

import { inTransaction, takeConnection } from "@/db/bounded";
import {
  AUTH_ERRORS,
  CODE_ATTEMPTS,
  CODE_VALIDITY_MINUTES,
  RESEND_DELAY_SECONDS,
  emailSchema,
  signInRequestSchema,
  verifyRequestSchema,
} from "@/lib/auth/protocol";
import {
  answer,
  clientOrigin,
  readSmallJson,
  refuseForeignRequest,
} from "@/server/http";
import { reportFailure } from "@/server/log";
import { noteCall } from "@/server/observability/call-log";
import {
  sendFailure,
  shortSessionId,
} from "@/server/observability/failure-report";

import {
  AuthConfigError,
  normalizeEmail,
  readAuthConfig,
  type AuthConfig,
} from "./config";
import {
  clearedSessionCookie,
  readSessionToken,
  sessionCookie,
  sessionEnd,
} from "./cookies";
import { describeDevice } from "./device";
import {
  MailError,
  newSignInMessage,
  signInMessage,
  transportFor,
  type MailMessage,
  type SendMail,
} from "./mail";
import {
  AUTH_REQUEST_LOCK,
  consumeChallenge,
  createChallenge,
  createSession,
  failureWait,
  forgetOldRecords,
  recordFailure,
  revokeSession,
  spendCodeAttempt,
  takeRequestTurn,
  type PaceLimits,
} from "./store";
import {
  hashCode,
  hashToken,
  keyedHash,
  newCode,
  newToken,
  sameHash,
} from "./tokens";

type Db = Pick<ClientBase, "query">;

export interface AuthConnection {
  client: Db;
  release: () => void;
}

export interface AuthRoutesOptions {
  connect?: () => Promise<AuthConnection>;
  readConfig?: () => AuthConfig;
  /** How emails leave; by default, the transport of the configuration. */
  send?: (config: AuthConfig) => SendMail;
  now?: () => Date;
  limits?: PaceLimits;
  /**
   * Runs a task once the answer has left: `after` of Next.js in a route
   * handler. Tests run it themselves.
   */
  defer?: (task: () => Promise<void>) => void;
}

export const DEFAULT_LIMITS: PaceLimits = {
  resendDelaySeconds: RESEND_DELAY_SECONDS,
  perPairPerHour: 5,
  perPairPerDay: 10,
  perAddressPerHour: 10,
  perAddressPerDay: 20,
  perOriginPerHour: 20,
  failuresPerHour: 30,
};

/**
 * The largest body read: an address of 254 characters fits in it, even with
 * each one escaped (six bytes). Signing out reads no body.
 */
const MAX_BODY_BYTES = 4096;

export interface AuthRoutes {
  request: (request: Request) => Promise<Response>;
  verify: (request: Request) => Promise<Response>;
  signOut: (request: Request) => Promise<Response>;
}

const connectToPool = async (): Promise<AuthConnection> => {
  const client = await takeConnection();
  return { client, release: () => client.release() };
};

const ROUTES = {
  request: "/api/auth/request",
  verify: "/api/auth/verify",
  signOut: "/api/auth/logout",
} as const;

type Route = (typeof ROUTES)[keyof typeof ROUTES];

const unavailable = () => answer(503, { error: AUTH_ERRORS.unavailable });

/** The same whatever the limit reached, and whatever the address. */
const throttled = (retryAfter: number) =>
  answer(
    429,
    { error: AUTH_ERRORS.tooManyRequests, retryAfter },
    { "Retry-After": String(retryAfter) },
  );

/** Out of time, out of tries, already used, or no longer of the account. */
const expired = () => answer(410, { error: AUTH_ERRORS.expired });

export function createAuthRoutes(options: AuthRoutesOptions = {}): AuthRoutes {
  const connect = options.connect ?? connectToPool;
  const readConfig = options.readConfig ?? (() => readAuthConfig());
  const send =
    options.send ?? ((config: AuthConfig) => transportFor(config.transport));
  const now = options.now ?? (() => new Date());
  const limits = options.limits ?? DEFAULT_LIMITS;
  const defer = options.defer ?? after;

  function config(route: Route): AuthConfig | null {
    try {
      return readConfig();
    } catch (error) {
      if (!(error instanceof AuthConfigError)) throw error;
      // Names of the variables only: never a value.
      console.error(error.message);
      void sendFailure({
        what: "Sign-in: the environment variables are not complete",
        error,
        route,
      });
      return null;
    }
  }

  async function withConnection(
    route: Route,
    run: (db: Db) => Promise<Response>,
  ): Promise<Response> {
    let connection: AuthConnection;
    try {
      connection = await connect();
    } catch (error) {
      reportFailure("Sign-in: the database cannot be reached", error, {
        route,
      });
      return unavailable();
    }
    try {
      return await run(connection.client);
    } catch (error) {
      reportFailure("Sign-in: the request failed", error, { route });
      return unavailable();
    } finally {
      connection.release();
    }
  }

  /**
   * Sends an email after the answer. A failure cannot be shown any more: the
   * page offers to send a code again. Its log names the failure, never the
   * address.
   */
  function sendLater(
    route: Route,
    settings: AuthConfig,
    message: MailMessage,
  ): void {
    defer(async () => {
      try {
        await send(settings)(message);
      } catch (error) {
        if (error instanceof MailError) {
          const what = `Sign-in: ${error.message}`;
          console.error(what);
          void sendFailure({ what, error, route });
        } else {
          reportFailure("Sign-in: the email could not be sent", error, {
            route,
          });
        }
      }
    });
  }

  async function requestEmail(request: Request): Promise<Response> {
    const foreign = refuseForeignRequest(request);
    if (foreign !== null) return foreign;
    const body = signInRequestSchema.safeParse(
      await readSmallJson(request, MAX_BODY_BYTES),
    );
    if (!body.success) {
      return answer(400, { error: AUTH_ERRORS.invalidRequest });
    }
    const email = emailSchema.safeParse(body.data.email);
    if (!email.success) {
      return answer(400, { error: AUTH_ERRORS.invalidEmail });
    }
    const address = normalizeEmail(email.data);
    const settings = config(ROUTES.request);
    if (settings === null) return unavailable();
    const { account, secret } = settings;

    return withConnection(ROUTES.request, async (connection) => {
      const at = now();
      const origin = clientOrigin(request);
      const keys = {
        pair: keyedHash(secret, "pair", `${origin}\0${address}`),
        address: keyedHash(secret, "address", address),
        origin: keyedHash(secret, "origin", origin),
      };
      const isAccount = address === account.email;
      const challengeId = randomUUID();
      // Without account, a code nobody has: a token, never six digits, so
      // that no code typed can match it.
      const code = isAccount ? newCode() : newToken();
      const expiresAt = new Date(at.getTime() + CODE_VALIDITY_MINUTES * 60_000);

      const wait = await inTransaction(connection, async (db) => {
        await db.query("select pg_advisory_xact_lock($1)", [AUTH_REQUEST_LOCK]);
        await forgetOldRecords(db, at);
        // Counted before the address is looked at: the same pace for all.
        const turn = await takeRequestTurn(db, keys, at, limits);
        if (turn === 0) {
          await createChallenge(db, {
            id: challengeId,
            accountId: isAccount ? account.id : null,
            codeHash: hashCode(secret, challengeId, code),
            attempts: CODE_ATTEMPTS,
            now: at,
            expiresAt,
          });
        }
        return turn;
      });

      if (wait > 0) return throttled(wait);
      if (isAccount) {
        sendLater(
          ROUTES.request,
          settings,
          signInMessage({
            to: account.email,
            code,
            validMinutes: CODE_VALIDITY_MINUTES,
          }),
        );
      }
      return answer(200, {
        challengeId,
        expiresAt: expiresAt.toISOString(),
        resendAfter: limits.resendDelaySeconds,
      });
    });
  }

  async function verify(request: Request): Promise<Response> {
    const foreign = refuseForeignRequest(request);
    if (foreign !== null) return foreign;
    const body = verifyRequestSchema.safeParse(
      await readSmallJson(request, MAX_BODY_BYTES),
    );
    if (!body.success) {
      return answer(400, { error: AUTH_ERRORS.invalidRequest });
    }
    const settings = config(ROUTES.verify);
    if (settings === null) return unavailable();
    const { account, secret } = settings;
    const { challengeId, code } = body.data;
    const device = describeDevice(request);
    const origin = keyedHash(secret, "origin", clientOrigin(request));
    const at = now();

    /** Spends a try of the code: null when it is right, else the answer. */
    const checkCode = async (db: Db): Promise<Response | null> => {
      const attempt = await spendCodeAttempt(db, challengeId, at);
      if (attempt === null) return expired();
      if (sameHash(hashCode(secret, challengeId, code), attempt.codeHash)) {
        return null;
      }
      return answer(400, {
        error: AUTH_ERRORS.invalidCode,
        attemptsLeft: attempt.attemptsLeft,
      });
    };

    const openSession = async (db: Db): Promise<Response> => {
      // Another account when the address or the secret of the environment
      // changed since the email left: no session.
      if ((await consumeChallenge(db, challengeId, at)) !== account.id) {
        return expired();
      }
      const token = newToken();
      const id = randomUUID();
      noteCall({ device: shortSessionId(id) });
      await createSession(db, {
        id,
        accountId: account.id,
        tokenHash: hashToken(token),
        now: at,
        expiresAt: sessionEnd(at, at),
        device,
      });
      // The cookie of the new session takes the place of the one before in
      // this browser: nothing could close that one any more.
      const previous = readSessionToken(request);
      if (previous !== null) await revokeSession(db, hashToken(previous), at);
      return answer(
        200,
        { email: account.email },
        { "Set-Cookie": sessionCookie(token) },
      );
    };

    const response = await withConnection(ROUTES.verify, async (connection) => {
      const refused = await inTransaction(connection, async (db) => {
        // One call at a time, so that none misses the failure of another.
        await db.query("select pg_advisory_xact_lock($1)", [AUTH_REQUEST_LOCK]);
        // Before anything else: a call that must wait spends no try.
        const wait = await failureWait(db, origin, at, limits.failuresPerHour);
        if (wait > 0) return throttled(wait);
        const answered = await checkCode(db);
        if (answered !== null) await recordFailure(db, origin, at);
        return answered;
      });
      if (refused !== null) return refused;
      // A right code: its try stays spent whatever happens next, hence two
      // transactions. If the session cannot be opened, the code is not used
      // up either.
      return inTransaction(connection, async (db) => {
        const opened = await openSession(db);
        if (!opened.ok) await recordFailure(db, origin, at);
        return opened;
      });
    });
    // Once the session is written: not for one the database gave up on.
    if (response.ok) {
      sendLater(
        ROUTES.verify,
        settings,
        newSignInMessage({ to: account.email, device, at }),
      );
    }
    return response;
  }

  async function signOut(request: Request): Promise<Response> {
    const foreign = refuseForeignRequest(request);
    if (foreign !== null) return foreign;
    const done = () =>
      answer(200, {}, { "Set-Cookie": clearedSessionCookie() });
    const token = readSessionToken(request);
    if (token === null) return done();
    return withConnection(ROUTES.signOut, async (connection) => {
      const id = await inTransaction(connection, (db) =>
        revokeSession(db, hashToken(token), now()),
      );
      if (id !== undefined) noteCall({ device: shortSessionId(id) });
      return done();
    });
  }

  return { request: requestEmail, verify, signOut };
}
