"use client";

import { readDeviceState, type DeviceState } from "./device";
import { useLiveQuery } from "./use-live-query";

/**
 * The state of this device; `undefined` until the local database has answered.
 * A page shown again never acts on what it read before.
 */
export function useDeviceState(): DeviceState | undefined {
  return useLiveQuery(readDeviceState, { dropWhenHidden: true });
}
