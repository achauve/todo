import type { NextConfig } from "next";

import packageJson from "./package.json";
import { securityHeaders } from "./src/deployment/security-headers";

const nextConfig: NextConfig = {
  // Read by src/lib/version.ts. Vercel gives the commit.
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
    NEXT_PUBLIC_APP_COMMIT: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(
      0,
      7,
    ),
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
      headers: securityHeaders(process.env.NODE_ENV === "production"),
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

export default nextConfig;
