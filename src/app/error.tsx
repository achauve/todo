"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { PAGE } from "@/features/auth/styles";
import { reportError } from "@/lib/monitoring/identity";

/**
 * A page that could not be shown; most likely, a local database the browser
 * does not let us open. Loading the page again is the only thing to try.
 */
export default function ErrorPage({ error }: { error: Error }) {
  // Next.js only writes it in the console.
  useEffect(() => reportError(error), [error]);

  return (
    <main className={PAGE}>
      <h1 className="text-2xl font-semibold">
        Impossible d’afficher cette page
      </h1>
      <p>
        Rechargez l’application. En navigation privée, le navigateur peut
        refuser l’accès aux données de cet appareil.
      </p>
      <Button onClick={() => window.location.reload()}>Recharger</Button>
    </main>
  );
}
