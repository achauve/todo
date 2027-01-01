import { createAuthRoutes } from "@/server/auth/routes";
import { withCallLog } from "@/server/observability/call-log";

const routes = createAuthRoutes();

/** Seconds: past it, the host stops the function. */
export const maxDuration = 60;

export const POST = withCallLog("/api/auth/request", (request) =>
  routes.request(request),
);
