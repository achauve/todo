import { AppShell } from "@/components/app-shell/app-shell";
import { QuickCapture } from "@/features/capture/quick-capture";
import { SignInGate } from "@/features/auth/sign-in-gate";
import { SyncStarter } from "@/lib/sync/hooks";

/** Everything but the sign-in page: closed on a locked device. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SignInGate>
      <SyncStarter />
      <QuickCapture>
        <AppShell>{children}</AppShell>
      </QuickCapture>
    </SignInGate>
  );
}
