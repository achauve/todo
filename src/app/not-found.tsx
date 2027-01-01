import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { PAGE, PAGE_TITLE } from "@/features/auth/styles";

export const metadata: Metadata = { title: "Page introuvable" };

/** An address that leads to no screen. */
export default function NotFoundPage() {
  return (
    <main className={PAGE}>
      <h1 className={PAGE_TITLE}>Page introuvable</h1>
      <p>Cette adresse ne mène à aucun écran.</p>
      <Link href="/" className={buttonVariants()}>
        Aller à Aujourd’hui
      </Link>
    </main>
  );
}
