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

type Env = Record<string, string | undefined>;

export interface ProductionCheck {
  /** What stops the deployment. */
  problems: string[];
  /** What deserves a look, without stopping anything. */
  warnings: string[];
}

const PRODUCTION_BRANCH = "main";
const MIN_SECRET_LENGTH = 32;

/** Variables that only make sense on a development machine. */
const LOCAL_ONLY = ["APP_URL", "AUTH_MAIL_OUTBOX"];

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

function checkSignIn(env: Env, problems: string[]): void {
  const secret = env.AUTH_SECRET ?? "";
  if (!env.AUTH_EMAIL) {
    problems.push("AUTH_EMAIL is missing");
  } else if (!isEmail(env.AUTH_EMAIL.trim())) {
    problems.push("AUTH_EMAIL is not one email address");
  }
  if (secret === "") {
    problems.push("AUTH_SECRET is missing");
  } else if (secret.length < MIN_SECRET_LENGTH) {
    problems.push(
      `AUTH_SECRET must hold at least ${MIN_SECRET_LENGTH} characters`,
    );
  } else if (isPredictable(secret)) {
    problems.push(
      'AUTH_SECRET was not drawn at random: make one with "openssl rand -base64 32"',
    );
  }
  if (!env.RESEND_API_KEY) problems.push("RESEND_API_KEY is missing");
  if (!env.AUTH_MAIL_FROM) {
    problems.push("AUTH_MAIL_FROM is missing");
  } else if (!isEmail(senderAddress(env.AUTH_MAIL_FROM))) {
    problems.push(
      "AUTH_MAIL_FROM does not end with one email address, as in: Todo <connexion@mail.example.test>",
    );
  }
  if (env.AUTH_MAIL_TRANSPORT && env.AUTH_MAIL_TRANSPORT !== "resend") {
    problems.push(
      "AUTH_MAIL_TRANSPORT must not be set in production: emails would not leave",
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
  for (const name of LOCAL_ONLY) {
    if (env[name]) {
      check.warnings.push(`${name} is of no use in production: delete it`);
    }
  }
  return check;
}
