import { handlePush } from "@/server/sync/http";
import { withCallLog } from "@/server/observability/call-log";

/** Seconds: past it, the host stops the function. */
export const maxDuration = 60;

export const POST = withCallLog("/api/sync/push", (request) =>
  handlePush(request),
);
