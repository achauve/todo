"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { Fragment } from "react";

import { Kbd } from "@/components/kbd";
import { Panel, PANEL_TEXT, type Opener } from "@/components/panel";

/** The keys, then what they do. « puis »: one after the other. */
type Shortcut = readonly [keys: string, action: string];

const GROUPS: readonly { title: string; shortcuts: readonly Shortcut[] }[] = [
  {
    title: "Partout",
    shortcuts: [
      ["N", "Ajouter un todo"],
      ["/", "Rechercher"],
      ["F", "Changer de filtre : Tout, Pro, Perso"],
      ["P puis 0", "Ajouter ou retirer P0 du filtre (puis 1, 2)"],
      ["P puis T", "Afficher toutes les priorités"],
      ["Z", "Annuler le dernier geste"],
      ["Échap", "Fermer"],
      ["?", "Afficher cette aide"],
    ],
  },
  {
    title: "Dans une liste",
    shortcuts: [
      ["↑ ↓", "Passer d’un todo à l’autre"],
      ["Entrée", "Ouvrir"],
      ["C", "Cocher ou décocher"],
      ["D", "Reporter à demain"],
      ["S", "Reporter à la semaine prochaine"],
      ["R", "Choisir une autre date"],
      ["W", "Mettre en attente ou reprendre"],
    ],
  },
  {
    title: "Changer d’écran",
    shortcuts: [
      ["G puis A", "Aujourd’hui"],
      ["G puis B", "Boîte de réception"],
      ["G puis V", "À venir"],
      ["G puis W", "En attente"],
      ["G puis T", "Terminés"],
      ["G puis P", "Projets"],
    ],
  },
];

export function ShortcutsHelp({
  opener,
  onClose,
}: {
  opener: Opener;
  onClose: () => void;
}) {
  return (
    <Panel
      title="Raccourcis clavier"
      opener={opener}
      onClose={onClose}
      className="lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:w-[min(62rem,calc(100vw-2rem))]"
    >
      <Dialog.Close
        aria-label="Fermer"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:top-3.5 lg:right-3.5 lg:size-8"
      >
        <X aria-hidden="true" className="size-5 stroke-[1.75]" />
      </Dialog.Close>
      <div className="grid gap-5 lg:grid-cols-3 lg:gap-6">
        {GROUPS.map(({ title, shortcuts }) => (
          <section key={title}>
            <h3 className="border-b border-border pb-1.5 text-sm font-semibold">
              {title}
            </h3>
            <dl>
              {shortcuts.map(([keys, action]) => (
                <div
                  key={keys}
                  className="flex min-h-8 items-center gap-3 lg:min-h-7.5"
                >
                  <dt className="flex-[0_0_6rem] text-[0.8125rem] whitespace-nowrap text-muted-foreground">
                    {keys.split(" ").map((key, index) => (
                      <Fragment key={key}>
                        {index === 0 ? null : " "}
                        {key === "puis" ? key : <Kbd>{key}</Kbd>}
                      </Fragment>
                    ))}
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className={PANEL_TEXT}>
        Les raccourcis sont inactifs pendant la saisie d’un texte.
      </p>
    </Panel>
  );
}
