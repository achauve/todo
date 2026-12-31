import { AppShell } from "@/components/app-shell/app-shell";
import { UndoProvider } from "@/components/undo";
import { QuickCapture } from "@/features/capture/quick-capture";
import { SignInGate } from "@/features/auth/sign-in-gate";
import { SyncStarter } from "@/lib/sync/hooks";

/** Everything but the sign-in page: closed on a locked device. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SignInGate>
      <SyncStarter />
      <UndoProvider>
        <QuickCapture>
          <AppShell>{children}</AppShell>
        </QuickCapture>
      </UndoProvider>
    </SignInGate>
  );
}
