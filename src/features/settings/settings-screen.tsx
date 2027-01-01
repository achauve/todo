import { SETTINGS } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { InstallSection } from "@/components/pwa/install-section";
import { AccountSection } from "@/features/auth/account-section";
import { ShortcutsSection } from "@/features/shortcuts/shortcuts-section";
import { APP_COMMIT, APP_VERSION } from "@/lib/version";

export function SettingsScreen() {
  return (
    <>
      <PageHeader title={SETTINGS.label} hasFilter={false} />
      <div className="grid max-w-2xl gap-6 px-4 py-2 lg:px-0">
        <InstallSection />
        <AccountSection />
        <ShortcutsSection />
        <p className="text-sm text-muted-foreground">
          Version {APP_VERSION}
          {APP_COMMIT === null ? null : ` (${APP_COMMIT})`}
        </p>
      </div>
    </>
  );
}
