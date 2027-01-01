/**
 * What a production deployment must be given, checked by the build command
 * (scripts/vercel-build.ts) before anything is built or migrated: a missing
 * variable fails the deployment and the version online keeps serving, rather
 * than showing up at the first sign-in.
 *
 * The messages name variables and never quote a value.
 */
import { z } from "zod";

import {
  isLocalUrl,
  isPooledUrl,
  isStrictlyEncrypted,
  notEncrypted,
} from "@/db/connection";
import {
  AUTH_ENV,
  AuthConfigError,
  MIN_SECRET_LENGTH,
  readAuthConfig,
} from "@/server/auth/config";

import { SENTRY_ENV, sentryOrigin } from "./sentry";

type Env = Record<string, string | undefined>;

export interface ProductionCheck {
  /** What stops the deployment. */
  problems: string[];
  /** What deserves a look, without stopping anything. */
  warnings: string[];
}

const PRODUCTION_BRANCH = "main";

/** Variables that only make sense on a development machine. */
const LOCAL_ONLY = [AUTH_ENV.appUrl, AUTH_ENV.outbox];

/**
 * Whether a secret, however long, was not drawn at random: few different
 * characters, one piece repeated, or characters that follow each other.
 */
function isPredictable(secret: string): boolean {
  if (new Set(secret).size < 8) return true;
  if ((secret + secret).indexOf(secret, 1) < secret.length) return true;
  let following = 0;
  for (let index = 1; index < secret.length; index += 1) {
    const step = secret.charCodeAt(index) - secret.charCodeAt(index - 1);
    if (Math.abs(step) <= 1) following += 1;
  }
  return following > secret.length / 2;
}

/** The address of an `AUTH_MAIL_FROM`: `Todo <a@b.c>`, or `a@b.c` alone. */
function senderAddress(from: string): string {
  return /<([^<>]*)>$/.exec(from.trim())?.[1] ?? from.trim();
}

const isEmail = (value: string) => z.email().safeParse(value).success;

/** The rules of the application, then what only shows once it is online. */
function checkSignIn(env: Env, problems: string[]): void {
  try {
    // The build command itself does not run in production mode.
    readAuthConfig({ ...env, NODE_ENV: "production" });
  } catch (error) {
    if (!(error instanceof AuthConfigError)) throw error;
    problems.push(...error.problems);
  }
  const secret = env[AUTH_ENV.secret] ?? "";
  if (secret.length >= MIN_SECRET_LENGTH && isPredictable(secret)) {
    problems.push(
      `${AUTH_ENV.secret} was not drawn at random: make one with "openssl rand -base64 32"`,
    );
  }
  const from = env[AUTH_ENV.from];
  if (from && !isEmail(senderAddress(from))) {
    problems.push(
      `${AUTH_ENV.from} does not end with one email address, as in: Todo <connexion@mail.example.test>`,
    );
  }
}

function readDatabaseUrl(
  env: Env,
  name: string,
  problems: string[],
): URL | undefined {
  const value = env[name] ?? "";
  if (value === "") {
    problems.push(`${name} is missing`);
    return undefined;
  }
  if (!URL.canParse(value) || !/^postgres(ql)?:/.test(value)) {
    problems.push(`${name} is not a postgres:// connection string`);
    return undefined;
  }
  if (isLocalUrl(value, {})) {
    problems.push(`${name} points at this machine, not at the database`);
    return undefined;
  }
  if (!isStrictlyEncrypted(value)) problems.push(notEncrypted(name));
  return new URL(value);
}

function checkDatabase(env: Env, { problems, warnings }: ProductionCheck) {
  const pooled = readDatabaseUrl(env, "DATABASE_URL", problems);
  const direct = readDatabaseUrl(env, "DATABASE_URL_UNPOOLED", problems);
  if (pooled !== undefined && !isPooledUrl(pooled.href)) {
    warnings.push(
      "DATABASE_URL does not point at the pooled endpoint (host ending in -pooler): the database limits the number of direct connections",
    );
  }
  if (direct !== undefined && isPooledUrl(direct.href)) {
    problems.push(
      "DATABASE_URL_UNPOOLED points at the pooled endpoint (host ending in -pooler): migrations need the direct address",
    );
  }
  // Migrating one database and serving another would break the application.
  const place = (url: URL) =>
    url.hostname.replace("-pooler", "") + url.pathname;
  if (
    pooled !== undefined &&
    direct !== undefined &&
    place(pooled) !== place(direct)
  ) {
    problems.push(
      "DATABASE_URL and DATABASE_URL_UNPOOLED point at different databases",
    );
  }
}

/** Sentry is optional: nothing about it stops a deployment. */
function checkSentry(env: Env, warnings: string[]): void {
  const dsn = env[SENTRY_ENV.dsn];
  if (dsn && sentryOrigin(dsn) === null) {
    warnings.push(
      `${SENTRY_ENV.dsn} is not the address of a Sentry project: nothing will reach Sentry`,
    );
  }
  const upload = [SENTRY_ENV.token, SENTRY_ENV.org, SENTRY_ENV.project];
  const missing = [SENTRY_ENV.dsn, ...upload].filter((name) => !env[name]);
  if (upload.some((name) => env[name]) && missing.length > 0) {
    warnings.push(
      `the source maps are not sent to Sentry without ${missing.join(", ")}`,
    );
  }
}

/** Checks the variables of a production deployment. */
export function checkProductionEnvironment(env: Env): ProductionCheck {
  const check: ProductionCheck = { problems: [], warnings: [] };
  // Given by Vercel for a deployment that comes from Git.
  const branch = env.VERCEL_GIT_COMMIT_REF;
  if (branch && branch !== PRODUCTION_BRANCH) {
    check.problems.push(
      `only the branch ${PRODUCTION_BRANCH} is deployed to production`,
    );
  }
  checkSignIn(env, check.problems);
  checkDatabase(env, check);
  checkSentry(env, check.warnings);
  for (const name of LOCAL_ONLY) {
    if (env[name]) {
      check.warnings.push(`${name} is of no use in production: delete it`);
    }
  }
  return check;
}
