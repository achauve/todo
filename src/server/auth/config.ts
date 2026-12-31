/**
 * Configuration of sign-in, read from the environment at every request: the
 * only account, the secret, and how emails leave. Nothing of it is in the
 * repository; `.env.example` lists the names with fake values.
 */
import { randomBytes } from "node:crypto";

import { emailSchema } from "@/lib/auth/protocol";

import { accountIdHash } from "./tokens";

/** The only account of the application. */
export interface Account {
  /** Computed from the address (`accountId`). */
  id: string;
  /** Normalised address: trimmed, lower case. */
  email: string;
}

export type MailTransportConfig =
  | { kind: "resend"; apiKey: string; from: string }
  | { kind: "capture"; outbox: string };

export interface AuthConfig {
  account: Account;
  /** Key of the hashes of codes, addresses, origins and of the account. */
  secret: string;
  transport: MailTransportConfig;
}

/** Names of the environment variables, as `.env.example` documents them. */
export const AUTH_ENV = {
  email: "AUTH_EMAIL",
  secret: "AUTH_SECRET",
  appUrl: "APP_URL",
  transport: "AUTH_MAIL_TRANSPORT",
  outbox: "AUTH_MAIL_OUTBOX",
  resendApiKey: "RESEND_API_KEY",
  from: "AUTH_MAIL_FROM",
} as const;

export const DEFAULT_OUTBOX = ".mail-outbox";
export const MIN_SECRET_LENGTH = 32;

/** The configuration is incomplete: the names of what is missing, no value. */
export class AuthConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Sign-in is not configured: ${problems.join("; ")}`);
    this.name = "AuthConfigError";
  }
}

/** Trimmed, lower case: how addresses are compared. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Identifier of the account of an address: a hash of it keyed with
 * `AUTH_SECRET`. Changing either gives another account: the sessions of the
 * one before are refused, and each device asks for a code once, losing nothing.
 */
export function accountId(email: string, secret: string): string {
  return accountIdHash(secret, normalizeEmail(email));
}

type Env = Record<string, string | undefined>;

const isProduction = (env: Env) => env.NODE_ENV === "production";

// Outside production, a secret drawn once per process when none is given:
// sessions then hold until the server restarts, which is enough to try it.
const holder = globalThis as { todoAuthSecret?: string };

function readSecret(env: Env, problems: string[]): string {
  const secret = env[AUTH_ENV.secret];
  if (secret !== undefined && secret !== "") {
    if (secret.length < MIN_SECRET_LENGTH) {
      problems.push(
        `${AUTH_ENV.secret} must hold at least ${MIN_SECRET_LENGTH} characters`,
      );
    }
    return secret;
  }
  if (isProduction(env)) {
    problems.push(`${AUTH_ENV.secret} is missing`);
    return "";
  }
  holder.todoAuthSecret ??= randomBytes(32).toString("base64url");
  return holder.todoAuthSecret;
}

/** A problem names the variable and never quotes its value. */
function readEmail(env: Env, secret: string, problems: string[]): Account {
  const email = normalizeEmail(env[AUTH_ENV.email] ?? "");
  if (email === "") {
    problems.push(`${AUTH_ENV.email} is missing`);
  } else if (!emailSchema.safeParse(email).success) {
    problems.push(`${AUTH_ENV.email} is not one email address`);
  }
  return { id: accountId(email, secret), email };
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether the host of a URL is this machine, by its names. */
export const isLocalHost = (hostname: string) => LOCAL_HOSTS.has(hostname);

/** `APP_URL` when it is on this machine: null for any other, or none. */
function localAppUrl(env: Env): URL | null {
  if (env.VERCEL_ENV) return null;
  try {
    const url = new URL(env[AUTH_ENV.appUrl] ?? "");
    return isLocalHost(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/**
 * A production build that serves this machine only, over plain HTTP:
 * `pnpm start` and the end-to-end tests, where a browser refuses a Secure
 * cookie. `APP_URL` says it, never a request. Such a build then answers this
 * machine only (`refuseForeignRequest`).
 */
export function servesPlainHttpHere(env: Env): boolean {
  return localAppUrl(env)?.protocol === "http:";
}

function readTransport(env: Env, problems: string[]): MailTransportConfig {
  const kind =
    env[AUTH_ENV.transport] || (isProduction(env) ? "resend" : "capture");
  if (kind === "capture") {
    // A production build keeps its emails to itself only on this machine:
    // anywhere else, codes written to disk would never arrive.
    if (isProduction(env) && localAppUrl(env) === null) {
      problems.push(
        `${AUTH_ENV.transport}=capture is refused in production, but for an ${AUTH_ENV.appUrl} on this machine`,
      );
    }
    return { kind, outbox: env[AUTH_ENV.outbox] || DEFAULT_OUTBOX };
  }
  if (kind !== "resend") {
    problems.push(`${AUTH_ENV.transport} must be "resend" or "capture"`);
    return { kind: "capture", outbox: DEFAULT_OUTBOX };
  }
  const apiKey = env[AUTH_ENV.resendApiKey] ?? "";
  const from = env[AUTH_ENV.from] ?? "";
  if (apiKey === "") problems.push(`${AUTH_ENV.resendApiKey} is missing`);
  if (from === "") problems.push(`${AUTH_ENV.from} is missing`);
  return { kind, apiKey, from };
}

/** Reads and checks the configuration, or throws `AuthConfigError`. */
export function readAuthConfig(env: Env = process.env): AuthConfig {
  const problems: string[] = [];
  const secret = readSecret(env, problems);
  const account = readEmail(env, secret, problems);
  const transport = readTransport(env, problems);
  if (problems.length > 0) throw new AuthConfigError(problems);
  return { account, secret, transport };
}

/**
 * The account alone, for the guard: how emails leave does not matter to a
 * session. A missing or wrong variable throws `AuthConfigError`: the service
 * is unavailable, which opens nothing and never locks a device, rather than
 * every session refused, which would lock them all.
 */
export function readAccount(env: Env = process.env): Account {
  const problems: string[] = [];
  const secret = readSecret(env, problems);
  const account = readEmail(env, secret, problems);
  if (problems.length > 0) throw new AuthConfigError(problems);
  return account;
}
