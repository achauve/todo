"use client";

import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

import { getLocalDb } from "./db";
import { readDeviceState, type DeviceState } from "./device";

/**
 * The state of this device, live in every tab; `undefined` until the local
 * database has answered (and in the prerender, which has none).
 *
 * Next.js keeps the pages it left, hidden, with their state: the value is
 * dropped when the page hides, so that a page shown again never acts on what
 * it read before.
 */
export function useDeviceState(): DeviceState | undefined {
  const [state, setState] = useState<DeviceState>();
  useEffect(() => {
    const subscription = liveQuery(() =>
      readDeviceState(getLocalDb()),
    ).subscribe(setState);
    return () => {
      subscription.unsubscribe();
      setState(undefined);
    };
  }, []);
  return state;
}
