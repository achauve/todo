/** Runs in the browser before the application is interactive (Next.js). */
import { watchFrozenNavigations } from "@/lib/pwa/frozen-navigation";

/** Called by the router when a navigation starts. */
export const onRouterTransitionStart = watchFrozenNavigations();
