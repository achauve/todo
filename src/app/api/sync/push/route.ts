import { handlePush } from "@/server/sync/http";

/** Seconds: past it, the host stops the function. */
export const maxDuration = 60;

export function POST(request: Request): Promise<Response> {
  return handlePush(request);
}
