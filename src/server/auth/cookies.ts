/** The session cookie: what it holds, its attributes, and how it is read. */
import { servesPlainHttpHere } from "./config";

/** The name on plain HTTP on this machine, where a browser refuses the next. */
export const SESSION_COOKIE = "todo_session";

/**
 * The name everywhere else. A browser takes a cookie so named only from this
 * very host, over HTTPS and for every path: nothing else can set it.
 */
export const HOST_SESSION_COOKIE = `__Host-${SESSION_COOKIE}`;

/** 90 days, renewed at every sync. */
export const SESSION_LIFETIME_SECONDS = 90 * 24 * 60 * 60;

/** However much it is used, a session ends this long after the sign-in. */
export const SESSION_MAX_MONTHS = 6;

/**
 * When a session ends if it is not used any more: 90 days from `now`, and
 * never past six calendar months after the sign-in (the last day of the month
 * when it is too short: 31 August gives 28 February).
 */
export function sessionEnd(signedInAt: Date, now: Date): Date {
  const last = new Date(signedInAt);
  last.setUTCMonth(last.getUTCMonth() + SESSION_MAX_MONTHS);
  // Too short a month spills over into the next one.
  if (last.getUTCDate() !== signedInAt.getUTCDate()) last.setUTCDate(0);
  const idle = now.getTime() + SESSION_LIFETIME_SECONDS * 1000;
  return new Date(Math.min(idle, last.getTime()));
}

/**
 * Whether the cookie is Secure and held to this host: always, but on plain
 * HTTP on this machine, where a browser refuses such a cookie (Safari does).
 * That is the development server, and a production build whose `APP_URL` says
 * so (the end-to-end tests). Decided on the configuration only, never on the
 * request; always true on Vercel.
 *
 * `next build` writes NODE_ENV into the code: a build is in production
 * whatever the environment says when it starts.
 */
export function isSecureContext(): boolean {
  if (process.env.VERCEL_ENV) return true;
  if (process.env.NODE_ENV !== "production") return false;
  return !servesPlainHttpHere(process.env);
}

/** Value of a cookie of the request, or null. */
export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (header === null) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }
  return null;
}

const currentName = () =>
  isSecureContext() ? HOST_SESSION_COOKIE : SESSION_COOKIE;

function cookieHeader(value: string, maxAge: number): string {
  return [
    `${currentName()}=${value}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(isSecureContext() ? ["Secure"] : []),
  ].join("; ");
}

/** Set-Cookie header that gives a session to the browser, for 90 days. */
export function sessionCookie(token: string): string {
  return cookieHeader(token, SESSION_LIFETIME_SECONDS);
}

/** Set-Cookie header that takes the session away from the browser. */
export function clearedSessionCookie(): string {
  return cookieHeader("", 0);
}

/** Session token of the request, if it looks like one. */
export function readSessionToken(request: Request): string | null {
  const value = readCookie(request, currentName());
  return value !== null && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}
