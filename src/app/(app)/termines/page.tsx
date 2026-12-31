import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Terminés" };

/** Empty until ticket #21. */
export default function DonePage() {
  return (
    <>
      <PageHeader title="Terminés" />
      <EmptyState title="Cet écran arrive bientôt">
        Il montrera les todos terminés, par date de fin.
      </EmptyState>
    </>
  );
}
