"use client";

import { CircleArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";

import { usePwa } from "./pwa-provider";

/**
 * A new version is ready; or the server refuses this one (`isRequired`), and
 * then even before the new one is found, as nothing is synced any more. The
 * page never changes version by itself: it would lose what is being typed.
 */
export function UpdateNotice({ isRequired = false }: { isRequired?: boolean }) {
  const { isUpdateReady, isUpdating, applyUpdate } = usePwa();
  if (!isUpdateReady && !isRequired) return null;
  return (
    <div
      role="status"
      className="mx-4 my-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-muted py-1.5 pr-1.5 pl-3 text-sm lg:mx-0"
    >
      <CircleArrowUp aria-hidden="true" className="size-5 flex-none" />
      <p className="min-w-48 flex-1">
        {isRequired ? (
          <>
            <strong className="font-semibold">Mise à jour requise.</strong> La
            synchronisation est arrêtée. Vos modifications restent sur cet
            appareil et partiront après la mise à jour.
          </>
        ) : (
          <>
            <strong className="font-semibold">
              Nouvelle version disponible.
            </strong>{" "}
            La page se rechargera.
          </>
        )}
      </p>
      <Button variant="outline" disabled={isUpdating} onClick={applyUpdate}>
        {isUpdating ? "Mise à jour…" : "Mettre à jour"}
      </Button>
    </div>
  );
}
