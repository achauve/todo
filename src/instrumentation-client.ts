/** Runs in the browser before the application is interactive (Next.js). */
import { config } from "zod";

import { watchFrozenNavigations } from "@/lib/pwa/frozen-navigation";

// Zod otherwise tries `new Function` once, which the Content-Security-Policy
// refuses and reports in the console.
config({ jitless: true });

/** Called by the router when a navigation starts. */
export const onRouterTransitionStart = watchFrozenNavigations();
