/**
 * The sign-in routes, as the browser calls them. Each call says what
 * happened in terms the screen can show; none throws.
 */
import type { z } from "zod";

import { displayHeader } from "@/lib/pwa/display";

import {
  AUTH_ERRORS,
  AUTH_PATHS,
  authErrorSchema,
  devicesSchema,
  disconnectedSchema,
  signInRequestedSchema,
  signedInSchema,
  signedOutSchema,
  type AuthErrorBody,
  type Devices,
  type Disconnected,
  type DisconnectRequest,
  type SignInRequested,
  type SignedIn,
  type VerifyRequest,
} from "./protocol";

type Failure<Reason extends string> = { ok: false; reason: Reason };
type Throttled = Failure<"tooManyRequests"> & { retryAfter: number };

export type RequestResult =
  | ({ ok: true } & SignInRequested)
  | Failure<"invalidEmail" | "unavailable">
  | Throttled;

export type VerifyResult =
  | ({ ok: true } & SignedIn)
  | (Failure<"invalidCode"> & { attemptsLeft: number })
  | Failure<"expired" | "unavailable">
  | Throttled;

/**
 * `refused`: the session of this device is over. The caller hands it to
 * `applyRefusal` (src/lib/local-db/device.ts), which locks or empties it.
 */
export type DevicesFailure =
  Failure<"unavailable"> | (Failure<"refused"> & { wipe: boolean });

/** Past it, a network that stays silent counts as none. */
export const REQUEST_TIMEOUT_MS = 20_000;

const UNAVAILABLE = { ok: false, reason: "unavailable" } as const;

/** What the route answered, or the error it gave: null for anything else. */
async function post<Schema extends z.ZodType>(
  path: string,
  body: unknown,
  schema: Schema,
  signal?: AbortSignal,
): Promise<{ data: z.infer<Schema> } | { error: AuthErrorBody } | null> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...displayHeader() },
      body: JSON.stringify(body),
      credentials: "same-origin",
      signal: AbortSignal.any([
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        ...(signal ? [signal] : []),
      ]),
    });
    const json: unknown = await response.json();
    return response.ok
      ? { data: schema.parse(json) }
      : { error: authErrorSchema.parse(json) };
  } catch {
    // Offline, too long, given up, or an answer that is not one of ours.
    return null;
  }
}

const throttled = ({ retryAfter = 60 }: AuthErrorBody): Throttled => ({
  ok: false,
  reason: "tooManyRequests",
  retryAfter,
});

export async function requestSignIn(email: string): Promise<RequestResult> {
  const answer = await post(
    AUTH_PATHS.request,
    { email },
    signInRequestedSchema,
  );
  if (answer === null) return UNAVAILABLE;
  if ("data" in answer) return { ok: true, ...answer.data };
  switch (answer.error.error) {
    case AUTH_ERRORS.invalidEmail:
      return { ok: false, reason: "invalidEmail" };
    case AUTH_ERRORS.tooManyRequests:
      return throttled(answer.error);
    default:
      return UNAVAILABLE;
  }
}

export async function verifySignIn(
  request: VerifyRequest,
): Promise<VerifyResult> {
  const answer = await post(AUTH_PATHS.verify, request, signedInSchema);
  if (answer === null) return UNAVAILABLE;
  if ("data" in answer) return { ok: true, ...answer.data };
  switch (answer.error.error) {
    case AUTH_ERRORS.invalidCode:
      return {
        ok: false,
        reason: "invalidCode",
        attemptsLeft: answer.error.attemptsLeft ?? 0,
      };
    case AUTH_ERRORS.expired:
      return { ok: false, reason: "expired" };
    case AUTH_ERRORS.tooManyRequests:
      return throttled(answer.error);
    default:
      return UNAVAILABLE;
  }
}

/**
 * Ends the session on the server. False when the server did not confirm.
 * `signal` gives up: the answer clears the cookie, which must not happen once
 * it is the one of the next session.
 */
export async function signOut(signal?: AbortSignal): Promise<boolean> {
  const answer = await post(AUTH_PATHS.signOut, {}, signedOutSchema, signal);
  return answer !== null && "data" in answer;
}

function devicesFailure(
  answer: { error: AuthErrorBody } | null,
): DevicesFailure {
  return answer?.error.error === AUTH_ERRORS.unauthenticated
    ? { ok: false, reason: "refused", wipe: answer.error.wipe === true }
    : UNAVAILABLE;
}

/** The devices the account is open on, this one first. */
export async function listDevices(): Promise<
  ({ ok: true } & Devices) | DevicesFailure
> {
  const answer = await post(AUTH_PATHS.devices, {}, devicesSchema);
  return answer !== null && "data" in answer
    ? { ok: true, ...answer.data }
    : devicesFailure(answer);
}

/** Disconnects one of them, or all the others. */
export async function disconnectDevices(
  request: DisconnectRequest,
): Promise<({ ok: true } & Disconnected) | DevicesFailure> {
  const answer = await post(AUTH_PATHS.disconnect, request, disconnectedSchema);
  return answer !== null && "data" in answer
    ? { ok: true, ...answer.data }
    : devicesFailure(answer);
}
