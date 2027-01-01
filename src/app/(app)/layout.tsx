import { AppShell } from "@/components/app-shell/app-shell";
import { UndoProvider } from "@/components/undo";
import { QuickCapture } from "@/features/capture/quick-capture";
import { SignInGate } from "@/features/auth/sign-in-gate";
import { Shortcuts } from "@/features/shortcuts/shortcuts";
import { SyncStarter } from "@/lib/sync/hooks";

/** Everything but the sign-in page: closed on a locked device. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SignInGate>
      <SyncStarter />
      <UndoProvider>
        <QuickCapture>
          <Shortcuts>
            <AppShell>{children}</AppShell>
          </Shortcuts>
        </QuickCapture>
      </UndoProvider>
    </SignInGate>
  );
}
