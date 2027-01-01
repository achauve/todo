import { createDeviceRoutes } from "@/server/auth/devices";
import { withCallLog } from "@/server/observability/call-log";

const routes = createDeviceRoutes();

/** Seconds: past it, the host stops the function. */
export const maxDuration = 60;

export const POST = withCallLog("/api/auth/devices/disconnect", (request) =>
  routes.disconnect(request),
);
