"use client";

import {
  CloudCheck,
  CloudOff,
  RefreshCw,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { usePwa } from "@/components/pwa/pwa-provider";
import { countPendingGestures } from "@/lib/local-db/mutations";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import type { SyncStatus } from "@/lib/sync/engine";
import { useSyncState } from "@/lib/sync/hooks";
import { cn } from "@/lib/utils";

/** What the last sync came to, and what still has to leave. */
export interface ShownSync {
  status: SyncStatus;
  /** Gestures the server does not know yet. */
  pendingCount: number;
}

export const ShownSyncContext = createContext<ShownSync>({
  status: "syncing",
  pendingCount: 0,
});

/**
 * Follows the sync for the whole shell. A sync runs every 30 seconds: while it
 * does, what the one before came to stays, or « Hors ligne » would blink, and
 * be read out again, at every try.
 */
export function SyncStatusProvider({ children }: { children: ReactNode }) {
  const { status } = useSyncState();
  const pendingCount = useLiveQuery(countPendingGestures) ?? 0;
  const [settled, setSettled] = useState<SyncStatus>("syncing");
  if (status !== "syncing" && status !== settled) setSettled(status);

  // Only a new version syncs again: it is looked for at once.
  const { checkForUpdate } = usePwa();
  const isOutdated = settled === "outdated";
  useEffect(() => {
    if (isOutdated) checkForUpdate();
  }, [isOutdated, checkForUpdate]);

  const value = useMemo(
    () => ({ status: settled, pendingCount }),
    [settled, pendingCount],
  );
  return <ShownSyncContext value={value}>{children}</ShownSyncContext>;
}

export const useShownSync = (): ShownSync => useContext(ShownSyncContext);

/** What the person should know; the rest is said quietly. */
const PROBLEMS: Partial<
  Record<SyncStatus, { label: string; icon: LucideIcon }>
> = {
  offline: { label: "Hors ligne", icon: CloudOff },
  outdated: { label: "Mise à jour requise", icon: TriangleAlert },
  error: { label: "Synchronisation impossible", icon: TriangleAlert },
};

/** Under the title, on mobile: only when the sync does not go through. */
export function SyncBanner() {
  const { status, pendingCount } = useShownSync();
  // `UpdateNotice` says it in full, at the same place.
  const problem = status === "outdated" ? undefined : PROBLEMS[status];
  return (
    <div role="status" className="lg:hidden">
      {problem === undefined ? null : (
        <p className="flex items-center gap-2 bg-warning-soft px-4 py-2 text-sm">
          <problem.icon
            aria-hidden="true"
            className="size-4 flex-none text-warning"
          />
          {problem.label}.
          {pendingCount === 0
            ? null
            : ` ${pendingCount} ${pendingCount === 1 ? "modification" : "modifications"} à envoyer.`}
        </p>
      )}
    </div>
  );
}

/** At the foot of the sidebar, and of the menu « Plus » on mobile. */
export function SyncRow({ className }: { className?: string }) {
  const { status, pendingCount } = useShownSync();
  const problem = PROBLEMS[status];
  const row = "flex items-center gap-2 text-[0.8125rem]";
  const isUpToDate = status === "synced" && pendingCount === 0;
  const Icon = isUpToDate ? CloudCheck : RefreshCw;
  return (
    <>
      {problem !== undefined ? null : (
        <p className={cn(row, "text-muted-foreground", className)}>
          <Icon aria-hidden="true" className="size-4.25 flex-none" />
          {isUpToDate ? "À jour" : "Synchronisation…"}
        </p>
      )}
      <div role="status">
        {problem === undefined ? null : (
          <p className={cn(row, "rounded-md bg-warning-soft", className)}>
            <problem.icon
              aria-hidden="true"
              className="size-4.25 flex-none text-warning"
            />
            {problem.label}
            {pendingCount === 0 ? null : `, ${pendingCount} à envoyer`}
          </p>
        )}
      </div>
    </>
  );
}
