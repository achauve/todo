/**
 * The two routes of the sync, as functions of a request. `requireSession`
 * comes before anything else is read.
 */
import { z } from "zod";

import { inPoolTransaction, inTransaction } from "@/db/bounded";
import {
  MIN_CLIENT_SCHEMA_VERSION,
  SYNC_ERRORS,
  SYNC_SCHEMA_VERSION,
  countRows,
  pullRequestSchema,
  pushRequestSchema,
  type MutationResult,
} from "@/lib/sync/protocol";
import {
  refusedSession,
  renewedSessionCookie,
  requireSession,
} from "@/server/auth/session";
import {
  TOO_LARGE,
  answer,
  readJson,
  refuseForeignRequest,
} from "@/server/http";
import { reportFailure } from "@/server/log";
import { noteCall } from "@/server/observability/call-log";
import { shortSessionId } from "@/server/observability/failure-report";

import { readChanges } from "./pull";
import { processPush } from "./push";
import type { Db } from "./rows";

/**
 * The largest body read. Below the limit of the host (4.5 MB). A push of the
 * longest notes goes past it: the device then sends fewer mutations at once.
 */
export const MAX_BODY_BYTES = { push: 4_000_000, pull: 4_096 } as const;

/** Pushes go one at a time: how long one waits for its turn. */
const PUSH_LOCK_TIMEOUT_MS = 15_000;

const versionSchema = z.looseObject({ schemaVersion: z.number().int() });

async function handle<Body>(
  step: "push" | "pull",
  request: Request,
  schema: z.ZodType<Body>,
  run: (db: Db, body: Body) => Promise<object>,
  db?: Db,
): Promise<Response> {
  const route = `/api/sync/${step}`;
  let device: string;
  try {
    const session = await requireSession(request, { counts: step, db });
    device = shortSessionId(session.id);
    noteCall({ device });
  } catch (error) {
    const refusal = refusedSession(error);
    if (refusal !== null) return refusal;
    reportFailure(`Sync ${step}: the session cannot be checked`, error, {
      route,
    });
    return answer(503, { error: SYNC_ERRORS.unavailable });
  }
  const foreign = refuseForeignRequest(request);
  if (foreign !== null) return foreign;

  const payload = await readJson(request, MAX_BODY_BYTES[step]);
  if (payload === TOO_LARGE) {
    return answer(413, { error: SYNC_ERRORS.tooLarge });
  }
  // The version first: a device too old may send what this server no longer
  // understands, and must be told why.
  const version = versionSchema.safeParse(payload);
  if (
    version.success &&
    version.data.schemaVersion < MIN_CLIENT_SCHEMA_VERSION
  ) {
    return answer(426, { error: SYNC_ERRORS.clientTooOld });
  }
  // A page of the next version, after a rollback: what this server does not
  // know would be refused for good, and the text lost on the device.
  if (version.success && version.data.schemaVersion > SYNC_SCHEMA_VERSION) {
    return answer(503, { error: SYNC_ERRORS.serverTooOld });
  }
  const body = schema.safeParse(payload);
  if (!body.success) return answer(400, { error: SYNC_ERRORS.invalidRequest });

  try {
    const work = (connection: Db) => run(connection, body.data);
    const result = await (db === undefined
      ? inPoolTransaction(work)
      : inTransaction(db, work));
    const cookie = renewedSessionCookie(request);
    return answer(200, result, cookie === null ? {} : { "Set-Cookie": cookie });
  } catch (error) {
    reportFailure(`Sync ${step}: the request failed`, error, { route, device });
    return answer(500, { error: SYNC_ERRORS.unavailable });
  }
}

/** `db`: the database of the tests; by default, a connection of the pool. */
export function handlePush(request: Request, db?: Db): Promise<Response> {
  return handle(
    "push",
    request,
    pushRequestSchema,
    async (connection, body) => {
      await connection.query(
        `set local statement_timeout = ${PUSH_LOCK_TIMEOUT_MS}`,
      );
      noteCall({ received: body.mutations.length });
      const response = await processPush(connection, body);
      const count = (wanted: MutationResult["status"]) =>
        response.results.filter(({ status }) => status === wanted).length;
      noteCall({
        applied: count("applied"),
        conflicts: count("conflict"),
        rejected: count("rejected"),
      });
      return response;
    },
    db,
  );
}

export function handlePull(request: Request, db?: Db): Promise<Response> {
  return handle(
    "pull",
    request,
    pullRequestSchema,
    async (connection, { cursor }) => {
      // One snapshot for every table.
      await connection.query(
        "set transaction isolation level repeatable read read only",
      );
      const response = await readChanges(connection, cursor);
      noteCall({ rows: countRows(response.rows) });
      return response;
    },
    db,
  );
}
