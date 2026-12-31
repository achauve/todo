import type { ReactNode } from "react";

import { ScreenCountsProvider } from "./screen-counts";
import { Sidebar } from "./sidebar";
import { SyncStatusProvider } from "./sync-status";
import { TabBar } from "./tab-bar";

/**
 * What surrounds every screen: the sidebar from 1024 px (`lg`), the tabs
 * below. Only one of the two shows. Each screen starts with a `PageHeader`.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SyncStatusProvider>
      <ScreenCountsProvider>
        <div className="flex min-h-dvh flex-col lg:flex-row lg:items-start">
          <Sidebar />
          <main className="min-w-0 flex-1 pr-[env(safe-area-inset-right)] pb-[calc(8.5rem+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] lg:max-w-280 lg:px-6 lg:pb-16">
            {children}
          </main>
          <TabBar />
        </div>
      </ScreenCountsProvider>
    </SyncStatusProvider>
  );
}
