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
      {/* On a large screen, what is not in the first column spans its rows, the
          last one taking what is left. */}
      <div className="grid max-w-2xl gap-6 px-4 py-2 lg:px-0 wide:max-w-none wide:grid-cols-[repeat(2,minmax(0,48rem))] wide:grid-rows-[auto_auto_auto_1fr] wide:items-start wide:gap-x-10 huge:grid-cols-[repeat(3,minmax(0,48rem))]">
        <InstallSection />
        <AccountSection />
        <ShortcutsSection />
        <p className="text-sm text-muted-foreground wide:col-start-1">
          Version {APP_VERSION}
          {APP_COMMIT === null ? null : ` (${APP_COMMIT})`}
        </p>
      </div>
    </>
  );
}
