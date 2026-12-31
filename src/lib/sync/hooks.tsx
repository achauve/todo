"use client";

import { useEffect, useSyncExternalStore } from "react";

import { INITIAL_SYNC_STATE, type SyncState } from "./engine";
import { getSyncEngine } from "./instance";

/** Where the sync stands, followed live. */
export function useSyncState(): SyncState {
  const engine = getSyncEngine();
  return useSyncExternalStore(
    engine.subscribe,
    engine.getState,
    () => INITIAL_SYNC_STATE,
  );
}

/** Syncs for as long as the application is open. Rendered once, by the layout. */
export function SyncStarter() {
  useEffect(() => getSyncEngine().start(), []);
  return null;
}
