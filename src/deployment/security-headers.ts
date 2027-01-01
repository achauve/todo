/**
 * Headers of every response (next.config.ts). `Strict-Transport-Security` is
 * not here: Vercel sends it.
 */
import { sentryOrigin } from "./sentry";

/** Browser features the application does not use, closed to it. */
const CLOSED_FEATURES = [
  "accelerometer",
  "camera",
  "display-capture",
  "geolocation",
  "gyroscope",
  "magnetometer",
  "microphone",
  "payment",
  "usb",
];

/**
 * Everything comes from, and goes to, our own origin; `policy` adds the one of
 * Sentry for what goes out. Scripts and styles
 * written in the page are allowed: the pages are static, and the inline scripts
 * of Next.js change at every build, which leaves no place for a nonce.
 */
const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
];

/** No `report-uri`: a report holds the whole address of the page. */
function policy(dsn: string | undefined): string {
  const origin = sentryOrigin(dsn);
  return [
    ...POLICY,
    ...(origin === null ? [] : [`connect-src 'self' ${origin}`]),
  ].join("; ");
}

/**
 * `dsn`: the address of the Sentry project, if there is one.
 * `production` is false for the development server, which needs `eval` and a
 * websocket: only the framing rule is sent then.
 */
export function securityHeaders(
  production: boolean,
  dsn?: string,
): { key: string; value: string }[] {
  return [
    // A private application: no search engine lists it (see robots.ts too).
    { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
    {
      key: "Content-Security-Policy",
      value: production ? policy(dsn) : "frame-ancestors 'none'",
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "same-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: CLOSED_FEATURES.map((feature) => `${feature}=()`).join(", "),
    },
  ];
}
