import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Aujourd’hui" };

/** Empty until ticket #16. */
export default function TodayPage() {
  return (
    <>
      <PageHeader title="Aujourd’hui" />
      <EmptyState title="Cet écran arrive bientôt">
        Il montrera les todos prévus aujourd’hui, les échéances du jour et les
        retards.
      </EmptyState>
    </>
  );
}
