import type { Metadata } from "next";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Projets" };

/** Empty until ticket #18. */
export default function ProjectsPage() {
  return (
    <>
      <PageHeader title="Projets" />
      <EmptyState title="Cet écran arrive bientôt">
        Il montrera vos projets et leurs todos.
      </EmptyState>
    </>
  );
}
