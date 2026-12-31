import { PageHeader } from "@/components/app-shell/page-header";
import { InstallSection } from "@/components/pwa/install-section";
import { AccountSection } from "@/features/auth/account-section";

/** Plain on purpose: its design comes with the mockups of ticket #4. */
export function SettingsScreen() {
  return (
    <>
      <PageHeader title="Réglages" hasFilter={false} />
      <div className="flex max-w-md flex-col gap-8 px-4 pt-2 lg:px-0">
        <InstallSection />
        <AccountSection />
      </div>
    </>
  );
}
