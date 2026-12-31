import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "À venir" };

/** Empty until ticket #19. */
export default function UpcomingPage() {
  return (
    <>
      <PageHeader title="À venir" />
      <EmptyState title="Cet écran arrive bientôt">
        Il montrera les todos des prochains jours, groupés par jour.
      </EmptyState>
    </>
  );
}
