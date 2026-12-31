import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "En attente" };

/** Empty until ticket #20. */
export default function WaitingPage() {
  return (
    <>
      <PageHeader title="En attente" />
      <EmptyState title="Cet écran arrive bientôt">
        Il montrera les todos qui dépendent de quelqu’un d’autre.
      </EmptyState>
    </>
  );
}
