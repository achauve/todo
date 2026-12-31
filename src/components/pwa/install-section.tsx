"use client";

import { Share, SquarePlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/app";

import { usePwa } from "./pwa-provider";

/**
 * How to install the application, for as long as it is not. iOS has no dialog
 * for it: the steps through the Share menu are spelled out.
 */
export function InstallSection() {
  const { installMode, promptInstall } = usePwa();
  if (installMode === "none") return null;
  return (
    <section aria-labelledby="install" className="flex flex-col gap-2">
      <h2 id="install" className="text-lg font-semibold">
        Installer l’application
      </h2>
      {installMode === "ios" ? (
        <>
          <p className="text-muted-foreground">
            Ajoutez {APP_NAME} à l’écran d’accueil. Sans cela, Safari peut
            effacer les données de cet appareil après sept jours sans
            utilisation.
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Touchez <strong className="font-semibold">Partager</strong>{" "}
              <Share
                aria-hidden="true"
                className="inline size-4 align-text-bottom"
              />{" "}
              dans Safari, derrière le bouton ••• s’il n’est pas visible.
            </li>
            <li>
              Choisissez{" "}
              <strong className="font-semibold">Sur l’écran d’accueil</strong>{" "}
              <SquarePlus
                aria-hidden="true"
                className="inline size-4 align-text-bottom"
              />
              .
            </li>
            <li>
              Touchez <strong className="font-semibold">Ajouter</strong>.
            </li>
          </ol>
        </>
      ) : (
        <>
          <p className="text-muted-foreground">
            {APP_NAME} s’ouvre alors dans sa propre fenêtre, comme une
            application.
          </p>
          <Button
            variant="outline"
            className="self-start"
            onClick={promptInstall}
          >
            Installer
          </Button>
        </>
      )}
    </section>
  );
}
