/**
 * The connected devices: the list, and disconnecting one or all the others.
 * Behind the guard, like every route that reads or writes; nobody ends their
 * own session from here.
 */
import type { ClientBase } from "pg";

import { inPoolTransaction, inTransaction } from "@/db/bounded";
import {
  AUTH_ERRORS,
  disconnectRequestSchema,
  type Devices,
  type Disconnected,
} from "@/lib/auth/protocol";
import { answer, readSmallJson, refuseForeignRequest } from "@/server/http";
import { reportFailure } from "@/server/log";
import { noteCall } from "@/server/observability/call-log";
import { shortSessionId } from "@/server/observability/failure-report";

import { refusedSession, requireSession, type Session } from "./session";
import { disconnectSessions, listSessions } from "./store";

type Db = Pick<ClientBase, "query">;

export interface DeviceRoutesOptions {
  /** The database of the tests; by default, a connection of the pool. */
  db?: () => Db;
  guard?: (request: Request) => Promise<Session>;
  now?: () => Date;
}

export interface DeviceRoutes {
  list: (request: Request) => Promise<Response>;
  disconnect: (request: Request) => Promise<Response>;
}

const MAX_BODY_BYTES = 1024;

export function createDeviceRoutes(
  options: DeviceRoutesOptions = {},
): DeviceRoutes {
  const { db } = options;
  const bounded = <T>(run: (db: Db) => Promise<T>): Promise<T> =>
    db === undefined ? inPoolTransaction(run) : inTransaction(db(), run);
  const guard = options.guard ?? ((request) => requireSession(request));
  const now = options.now ?? (() => new Date());

  /** Our own pages only, then the guard, then the request. */
  async function handle(
    route: string,
    request: Request,
    run: (session: Session) => Promise<Response>,
  ): Promise<Response> {
    const foreign = refuseForeignRequest(request);
    if (foreign !== null) return foreign;
    let device: string | undefined;
    try {
      const session = await guard(request);
      device = shortSessionId(session.id);
      noteCall({ device });
      return await run(session);
    } catch (error) {
      const refused = refusedSession(error);
      if (refused !== null) return refused;
      reportFailure("Devices: the request failed", error, { route, device });
      return answer(503, { error: AUTH_ERRORS.unavailable });
    }
  }

  return {
    list: (request) =>
      handle("/api/auth/devices", request, async (session) => {
        const devices: Devices = {
          devices: await bounded((tx) => listSessions(tx, session, now())),
        };
        return answer(200, devices);
      }),
    disconnect: (request) =>
      handle("/api/auth/devices/disconnect", request, async (session) => {
        const body = disconnectRequestSchema.safeParse(
          await readSmallJson(request, MAX_BODY_BYTES),
        );
        if (!body.success) {
          return answer(400, { error: AUTH_ERRORS.invalidRequest });
        }
        const id = "id" in body.data ? body.data.id : null;
        // An identifier that is unknown, over, or this very session's all get
        // the same: nothing was disconnected.
        const done: Disconnected = {
          disconnected: await bounded((tx) =>
            disconnectSessions(tx, session, id, now()),
          ),
        };
        return answer(200, done);
      }),
  };
}
