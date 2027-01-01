import { liveQuery } from "dexie";

import { getLocalDb } from "@/lib/local-db/db";
import { readDeviceState } from "@/lib/local-db/device";

import { forgetDevice, identifyDevice, shortDeviceId } from "./identity";

/**
 * Names the device to Sentry while it is signed in, by a short hash of its
 * sign-in, in every tab. A refused session changes nothing: only a sign-out
 * forgets the device. Returns what stops it.
 */
export function followDevice(): () => void {
  let current: string | undefined;
  const subscription = liveQuery(() => readDeviceState(getLocalDb())).subscribe(
    {
      next: (state) => {
        const signInId = "signInId" in state ? state.signInId : undefined;
        if (signInId === current) return;
        if (current !== undefined) forgetDevice();
        current = signInId;
        if (signInId === undefined) return;
        shortDeviceId(signInId).then(
          (device) => {
            // Signed out, or in again, in the meantime.
            if (signInId === current) identifyDevice(device);
          },
          () => {},
        );
      },
      // The screens say that the local database cannot be read.
      error: () => {},
    },
  );
  return () => subscription.unsubscribe();
}
