"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

import { REQUEST_TIMEOUT_MS, signOut } from "@/lib/auth/client";
import {
  closeSessionAlone,
  holdSession,
  type SessionHold,
} from "@/lib/auth/session-lock";
import { getLocalDb } from "@/lib/local-db/db";
import {
  confirmRevocation,
  readDeviceState,
  type DeviceState,
} from "@/lib/local-db/device";

/** Wait after a failure: twice as long each time, up to the longest. */
export const FIRST_RETRY_MS = 2_000;
export const LONGEST_RETRY_MS = 5 * 60_000;

/** False when the server has still to be asked. */
const revoke = (signal: AbortSignal): Promise<boolean> =>
  closeSessionAlone(async () => {
    const db = getLocalDb();
    // Another tab may have signed in, or been answered, since.
    const state = await readDeviceState(db);
    if (state.lock !== "signedOut" || !state.revocationPending) return true;
    if (!(await signOut(signal))) return false;
    await confirmRevocation(db);
    return true;
  });

/**
 * Signed out without the server knowing yet (offline, server down, page
 * closed too soon): the session is ended as soon as it can be, so that the
 * cookie left on this device no longer opens it. Asked again after a failure,
 * and at once when the network or the page is back. Not while a code is being
 * typed: the session it opens would be the one ended.
 */
export function useRevocation(
  state: DeviceState | undefined,
  isSigningIn: boolean,
): void {
  const isPending =
    state?.lock === "signedOut" && state.revocationPending && !isSigningIn;
  // A layout effect: the sign-out has stopped by the time the field for the code
  // shows. After it, a sign-out could still leave for a moment.
  useLayoutEffect(() => {
    if (!isPending) return;
    const givenUp = new AbortController();
    let isAsking = false;
    let delay = FIRST_RETRY_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const ask = async () => {
      if (isAsking) return;
      isAsking = true;
      clearTimeout(timer);
      // A database that does not answer is a failure like another.
      const isDone = await revoke(givenUp.signal).catch(() => false);
      isAsking = false;
      if (isDone || givenUp.signal.aborted) return;
      timer = setTimeout(() => void ask(), delay);
      delay = Math.min(delay * 2, LONGEST_RETRY_MS);
    };
    const askNow = () => {
      delay = FIRST_RETRY_MS;
      void ask();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") askNow();
    };

    void ask();
    window.addEventListener("online", askNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      givenUp.abort();
      clearTimeout(timer);
      window.removeEventListener("online", askNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isPending]);
}

/**
 * While a code is being typed, no other tab ends the session. Gives what to
 * wait for before the code is sent: the end of a sign-out already on its way.
 */
export function useSessionHold(isSigningIn: boolean): () => Promise<void> {
  const hold = useRef<SessionHold | null>(null);
  useLayoutEffect(() => {
    if (!isSigningIn) return;
    const current = holdSession();
    hold.current = current;
    return () => {
      current.release();
      hold.current = null;
    };
  }, [isSigningIn]);
  return useCallback(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      hold.current?.held,
      // No sign-out lasts longer: a tab put to sleep holds the lock for nothing.
      new Promise((resolve) => {
        timer = setTimeout(resolve, REQUEST_TIMEOUT_MS);
      }),
    ]);
    clearTimeout(timer);
  }, []);
}
