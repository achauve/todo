/** What the build and the headers need to know of Sentry. */
import type { SentryBuildOptions } from "@sentry/nextjs/config";

/** The variables of Sentry. None is required. */
export const SENTRY_ENV = {
  dsn: "NEXT_PUBLIC_SENTRY_DSN",
  org: "SENTRY_ORG",
  project: "SENTRY_PROJECT",
  token: "SENTRY_AUTH_TOKEN",
} as const;

/**
 * Where the browser sends its errors, from the address of the project
 * (`https://<key>@<host>/<number>`); null when it is not one.
 */
export function sentryOrigin(dsn: string | undefined): string | null {
  if (!dsn || !URL.canParse(dsn)) return null;
  const { protocol, username, hostname, origin, pathname } = new URL(dsn);
  const isProject =
    protocol === "https:" &&
    /^\w+$/.test(username) &&
    // A name only: it goes into a header.
    /^[\w.-]+$/.test(hostname) &&
    /\/\d+$/.test(pathname);
  return isProject ? origin : null;
}

/**
 * The part of Sentry in the build: it names the release, sends the source maps
 * when the token is there, and deletes them from the site in any case. A
 * failure there never fails a deployment.
 */
export function sentryBuildOptions(
  env: Record<string, string | undefined>,
  { version, commit }: { version: string; commit: string },
): SentryBuildOptions {
  return {
    org: env[SENTRY_ENV.org],
    project: env[SENTRY_ENV.project],
    authToken: env[SENTRY_ENV.token],
    // As in « Réglages », and the same for the browser, the server and the maps.
    release: {
      name: `todo@${version}${commit && `+${commit}`}`,
      // Left out, it sends the Git history: names and e-mail addresses.
      setCommits: false,
      // Left out, it sends the address of the deployment on Vercel.
      deploy: false,
    },
    sourcemaps: { upload: Boolean(env[SENTRY_ENV.token]), delete: true },
    widenClientFileUpload: true,
    errorHandler: (error) => {
      // A refused token answers 401 or 403. The rest of the message stays out.
      const status = /: ([45]\d\d)\b/.exec(error.message)?.[1];
      console.warn(
        `Warning: Sentry failed during the build (${status ? `HTTP ${status}` : error.name})`,
      );
    },
    silent: true,
    telemetry: false,
    // Left out, the SDK adds a public route on Vercel.
    tunnelRoute: false,
    // Nothing wraps the routes: `src/server/observability/sentry.ts`.
    autoInstrument: false,
    buildTimeInstrumentation: false,
    routeManifestInjection: false,
    bundleSizeOptimizations: { excludeDebugStatements: true },
  };
}
