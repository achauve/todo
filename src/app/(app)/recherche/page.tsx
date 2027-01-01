import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Recherche" };

/** Empty until ticket #21. */
export default function SearchPage() {
  return (
    <>
      <PageHeader title="Recherche" hasSearch={false} />
      <EmptyState title="Cet écran arrive bientôt">
        Il cherchera dans les titres et les notes, même hors ligne.
      </EmptyState>
    </>
  );
}
