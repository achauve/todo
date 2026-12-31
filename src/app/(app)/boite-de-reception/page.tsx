import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Boîte de réception" };

/** Empty until ticket #14. */
export default function InboxPage() {
  return (
    <>
      <PageHeader title="Boîte de réception" />
      <EmptyState title="Cet écran arrive bientôt">
        Il montrera les todos à faire sans projet ni date.
      </EmptyState>
    </>
  );
}
