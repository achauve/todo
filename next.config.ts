import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

import packageJson from "./package.json";
import { securityHeaders } from "./src/deployment/security-headers";
import { SENTRY_ENV, sentryBuildOptions } from "./src/deployment/sentry";

const dsn = process.env[SENTRY_ENV.dsn] ?? "";
const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);

const nextConfig: NextConfig = {
  // Read by src/lib/version.ts. Vercel gives the commit.
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
    NEXT_PUBLIC_APP_COMMIT: commit,
    // Written even when empty: the build then leaves the code of Sentry out.
    NEXT_PUBLIC_SENTRY_DSN: dsn,
  },
  // The framework does not announce itself in a header.
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: securityHeaders(process.env.NODE_ENV === "production", dsn),
    },
    {
      // The browser always asks again for the service worker: a deployment
      // could go unnoticed otherwise.
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
      ],
    },
  ],
};

// Without a project address, Sentry takes no part in the build.
export default dsn === ""
  ? nextConfig
  : withSentryConfig(
      nextConfig,
      sentryBuildOptions(process.env, { version: packageJson.version, commit }),
    );
