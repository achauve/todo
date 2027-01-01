import { Suspense, type ReactNode } from "react";

import { TodoDetail } from "@/features/detail/todo-detail";

import { ScreenCountsProvider } from "./screen-counts";
import { Sidebar } from "./sidebar";
import { SyncStatusProvider } from "./sync-status";
import { TabBar } from "./tab-bar";

/**
 * What surrounds every screen: the sidebar from 1024 px (`lg`), the tabs
 * below. Only one of the two shows. The detail of a todo is next to the screen,
 * or over it on mobile: hidden but in its place, it keeps its scroll. Each screen starts with a `PageHeader`.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SyncStatusProvider>
      <ScreenCountsProvider>
        <div className="group/shell flex min-h-dvh flex-col lg:flex-row lg:items-start">
          <Sidebar />
          <main className="min-w-0 flex-1 pr-[env(safe-area-inset-right)] pb-[calc(8.5rem+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] max-lg:group-has-data-detail/shell:invisible lg:max-w-280 lg:px-6 lg:pb-16">
            {children}
          </main>
          <Suspense fallback={null}>
            <TodoDetail />
          </Suspense>
          <TabBar />
        </div>
      </ScreenCountsProvider>
    </SyncStatusProvider>
  );
}
