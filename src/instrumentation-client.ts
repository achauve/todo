/** Runs in the browser before the application is interactive (Next.js). */
import { config } from "zod";

import { watchFrozenNavigations } from "@/lib/pwa/frozen-navigation";

// Zod otherwise tries `new Function` once, which the Content-Security-Policy
// refuses and reports in the console.
config({ jitless: true });

// Without a project address, the build leaves this out, and Sentry with it.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  import("@/lib/monitoring/browser")
    .then(({ startBrowserMonitoring }) => startBrowserMonitoring())
    .catch(() => {
      // Blocked, unreachable or broken: the application goes on without it.
    });
}

/** Called by the router when a navigation starts. */
export const onRouterTransitionStart = watchFrozenNavigations();
