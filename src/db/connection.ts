import { Client, types } from "pg";

// A `date` stays the text "YYYY-MM-DD". By default `pg` makes it an instant,
// at midnight in the time zone of the server, which can fall on another day.
types.setTypeParser(types.builtins.DATE, (value) => value);

/** The address of the database is missing. The message holds no value. */
export class DatabaseUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseUrlError";
  }
}

type Env = Record<string, string | undefined>;

/**
 * Connection string of the Postgres database, from the environment, with
 * strict TLS (`withStrictSsl`). There is no default: pointing at the wrong
 * database must never happen by accident.
 */
export function requireDatabaseUrl(env: Env = process.env): string {
  const url = env.DATABASE_URL;
  if (!url) {
    throw new DatabaseUrlError(
      "DATABASE_URL is not set. Example: postgres://postgres@localhost:5432/todo (see README.md).",
    );
  }
  return withStrictSsl(url);
}

/**
 * The connection string with `sslmode=verify-full` written out: encrypted,
 * certificate and host name checked. Neon gives `sslmode=require`, which `pg` 8
 * reads as `verify-full` with a warning, and which `pg` 9 will read less
 * strictly.
 *
 * Everything else comes back as it was: no `sslmode` (a local database),
 * another mode, or a string that asks for the rules of libpq. A parameter name
 * written with a `%` could be one of those in disguise: left alone too.
 */
export function withStrictSsl(url: string): string {
  const start = url.indexOf("?");
  if (start === -1 || url.startsWith("/")) return url;
  const parameters = url.slice(start + 1).split("&");
  const untouchable = parameters.some(
    (parameter) =>
      parameter === "uselibpqcompat=true" ||
      parameter.split("=")[0]!.includes("%"),
  );
  if (untouchable) return url;
  const strict = parameters.map((parameter) =>
    parameter.replace(
      /^sslmode=(prefer|require|verify-ca)$/,
      "sslmode=verify-full",
    ),
  );
  return `${url.slice(0, start)}?${strict.join("&")}`;
}

/** Whether the connection is encrypted and the server checked. */
export function isStrictlyEncrypted(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const modes = new URL(withStrictSsl(url)).searchParams.getAll("sslmode");
  return modes.length > 0 && modes.every((mode) => mode === "verify-full");
}

/**
 * Whether a connection string points at the pooler of Neon (PgBouncer), whose
 * host name has a `-pooler` suffix.
 */
export function isPooledUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  return new URL(url).hostname.split(".")[0]!.endsWith("-pooler");
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether the database is on this machine, by its host name or a socket. */
export function isLocalUrl(url: string, env: Env = process.env): boolean {
  if (!URL.canParse(url)) return false;
  const { hostname, searchParams } = new URL(url);
  // As `pg` reads it: a `host` parameter wins over the address.
  const host =
    searchParams.getAll("host").at(-1) ||
    decodeURIComponent(hostname) ||
    env.PGHOST ||
    "localhost";
  return host.startsWith("/") || LOCAL_HOSTS.has(host.toLowerCase());
}

/** What is said of an address that is not `isStrictlyEncrypted`. */
export const notEncrypted = (name: string) =>
  `${name} does not ask for an encrypted and checked connection: it must hold sslmode=require (as Neon gives it) or sslmode=verify-full`;

/**
 * Connection string of the migrations: they hold a lock for their whole
 * session, which does not survive behind a pooler. Neon gives the direct
 * address as DATABASE_URL_UNPOOLED; where there is no pooler, DATABASE_URL is
 * direct already. Refuses a pooled address, and one that is not encrypted
 * unless the database is on this machine. The messages hold no value.
 */
export function requireDirectDatabaseUrl(env: Env = process.env): string {
  const name = env.DATABASE_URL_UNPOOLED
    ? "DATABASE_URL_UNPOOLED"
    : "DATABASE_URL";
  const url = requireDatabaseUrl({ DATABASE_URL: env[name] });
  if (isPooledUrl(url)) {
    throw new DatabaseUrlError(
      `${name} points at a pooled endpoint (host ending in -pooler). Migrations need the direct address, in DATABASE_URL_UNPOOLED.`,
    );
  }
  if (!isStrictlyEncrypted(url) && !isLocalUrl(url, env)) {
    throw new DatabaseUrlError(`${notEncrypted(name)}.`);
  }
  return url;
}

/**
 * Whether an error says that the connection was cut: by the server (class 57P
 * of Postgres), by the network, or noticed by `pg`, which gives no code.
 */
export function isConnectionLost(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = "code" in error ? String(error.code) : "";
  return (
    /^(57P0[123]|ECONNRESET|EPIPE|ETIMEDOUT)$/.test(code) ||
    /^Connection terminated/.test(error.message)
  );
}

/** Opens a single connection to the database. The caller must `end()` it. */
export async function connect(url = requireDatabaseUrl()): Promise<Client> {
  const client = new Client({ connectionString: url });
  // A connection cut between two queries stops the process when nobody
  // listens. The query under way, or the next one, fails and says so.
  client.on("error", () => {});
  await client.connect();
  return client;
}
