"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { SIGN_IN_PAGE } from "@/lib/auth/protocol";
import { useDeviceState } from "@/lib/local-db/use-device-state";

/**
 * Shows the application only on an open device (src/lib/local-db/device.ts);
 * any other goes to the sign-in page, offline too, and as soon as the lock
 * falls, in another tab included. Nothing shows until the local database has
 * answered, so that no content flashes before the sign-in page.
 */
export function SignInGate({ children }: { children: ReactNode }) {
  const lock = useDeviceState()?.lock;
  const router = useRouter();
  const isLocked = lock !== undefined && lock !== "open";
  useEffect(() => {
    if (isLocked) router.replace(SIGN_IN_PAGE);
  }, [isLocked, router]);
  return lock === "open" ? children : null;
}
