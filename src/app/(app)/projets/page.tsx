import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/app-shell/page-header";
import { ProjectsScreen } from "@/features/projects/projects-screen";

export const metadata: Metadata = { title: "Projets" };

export default function ProjectsPage() {
  return (
    // The address says which project: it is known in the browser only.
    <Suspense fallback={<PageHeader title="Projets" />}>
      <ProjectsScreen />
    </Suspense>
  );
}
