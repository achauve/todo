"use client";

import { Kbd } from "@/components/kbd";
import { SETTING, SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";

import { useOpenShortcutsHelp } from "./shortcuts";

/** In the settings, on desktop only: the keyboard is there. */
export function ShortcutsSection() {
  const openHelp = useOpenShortcutsHelp();
  return (
    <SettingsSection
      title="Clavier"
      className="max-lg:hidden huge:col-start-3 huge:row-span-4 huge:row-start-1"
    >
      <div className={SETTING}>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">Raccourcis</h3>
          <p className="text-sm/5 text-muted-foreground">
            La touche <Kbd>?</Kbd> les affiche depuis n’importe quel écran.
          </p>
        </div>
        <Button
          variant="outline"
          aria-haspopup="dialog"
          aria-keyshortcuts="?"
          onClick={(event) => openHelp(event.currentTarget)}
        >
          Voir les raccourcis
        </Button>
      </div>
    </SettingsSection>
  );
}
