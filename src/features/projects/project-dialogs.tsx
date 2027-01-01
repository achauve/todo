"use client";

import { Dialog } from "@base-ui/react/dialog";
import { TriangleAlert } from "lucide-react";
import { useId, useRef, useState, type ReactNode, type RefObject } from "react";

import { SpacePicker } from "@/components/space-picker";
import { Button } from "@/components/ui/button";
import { useAboveKeyboard } from "@/features/capture/use-above-keyboard";
import { isListed } from "@/lib/local-db/reads";
import {
  PROJECT_NAME_MAX_LENGTH,
  type Project,
  type Space,
} from "@/lib/model/schema";

import { spaceName } from "./project-text";

/** The button that takes the focus back. */
type Opener = RefObject<HTMLButtonElement | null>;

const ACTIONS = "mt-1 grid grid-cols-2 gap-2 lg:flex lg:justify-end";
const HELP = "text-[0.9375rem]/5.5 text-muted-foreground lg:text-sm/5";

/** A sheet from the bottom on mobile, a window on desktop. */
function Panel({
  title,
  opener,
  onClose,
  children,
}: {
  title: string;
  opener: Opener;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-20 bg-overlay" />
        <PanelPopup title={title} opener={opener}>
          {children}
        </PanelPopup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PanelPopup({
  title,
  opener,
  children,
}: {
  title: string;
  opener: Opener;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAboveKeyboard(popup);
  return (
    <Dialog.Popup
      ref={popup}
      finalFocus={opener}
      className="fixed inset-x-0 bottom-(--below,0px) z-21 grid max-h-[calc(100dvh-var(--below,0px)-env(safe-area-inset-top))] gap-3 overflow-y-auto rounded-t-xl bg-popover px-4 pt-5 pb-[calc(1rem+max(0px,env(safe-area-inset-bottom)-var(--below,0px)))] text-popover-foreground shadow-(--elevation) outline-none lg:inset-x-auto lg:top-36 lg:bottom-auto lg:left-1/2 lg:w-108 lg:-translate-x-1/2 lg:rounded-[0.625rem] lg:p-5"
    >
      <Dialog.Title className="text-lg/6 font-semibold wrap-anywhere">
        {title}
      </Dialog.Title>
      {children}
    </Dialog.Popup>
  );
}

const isSameName = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), "fr", { sensitivity: "accent" }) === 0;

/** Creates a project, or changes `project`. */
export function ProjectForm({
  project,
  startSpace,
  projects,
  opener,
  onSave,
  onClose,
}: {
  project?: Project;
  startSpace: Space;
  /** Every project, archived ones included: two cannot share a name. */
  projects: Iterable<Project>;
  opener: Opener;
  onSave: (values: { name: string; space: Space }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const [space, setSpace] = useState(startSpace);
  const nameId = useId();
  const errorId = useId();
  const twin = [...projects].find(
    (other) =>
      isListed(other) &&
      other.id !== project?.id &&
      other.space === space &&
      isSameName(other.name, name),
  );
  const canSave = name.trim() !== "" && twin === undefined;
  return (
    <Panel
      title={project === undefined ? "Nouveau projet" : "Modifier le projet"}
      opener={opener}
      onClose={onClose}
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSave) onSave({ name, space });
        }}
      >
        <div>
          <label
            htmlFor={nameId}
            className="mb-1.5 block text-sm font-semibold"
          >
            Nom
          </label>
          <input
            id={nameId}
            autoComplete="off"
            maxLength={PROJECT_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={twin !== undefined}
            aria-describedby={errorId}
            className="block min-h-11 w-full rounded-md border border-input bg-background px-3 aria-invalid:border-destructive aria-invalid:outline-1 aria-invalid:outline-destructive lg:min-h-9"
          />
        </div>
        <div id={errorId} role="status" className="empty:hidden">
          {twin === undefined ? null : (
            <p className="flex gap-1.5 text-sm text-destructive">
              <TriangleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 flex-none"
              />
              Un projet {spaceName(space)}{" "}
              {twin.archived ? "archivé porte" : "porte"} déjà ce nom.
            </p>
          )}
        </div>
        <div>
          <p aria-hidden="true" className="mb-1.5 text-sm font-semibold">
            Espace
          </p>
          <SpacePicker value={space} onChange={setSpace} />
        </div>
        <p className={HELP}>
          {project === undefined
            ? "Les todos rangés dans un projet prennent son espace."
            : "Si vous changez l’espace, ses todos suivent."}
        </p>
        <div className={ACTIONS}>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={!canSave}>
            {project === undefined ? "Créer" : "Enregistrer"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

/** Asks before it acts. The focus starts on what changes nothing. */
export function ConfirmDialog({
  title,
  text,
  action,
  isDestructive = false,
  opener,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  isDestructive?: boolean;
  opener: Opener;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Panel title={title} opener={opener} onClose={onClose}>
      <Dialog.Description className={HELP}>{text}</Dialog.Description>
      <div className={ACTIONS}>
        <Button variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button
          variant={isDestructive ? "destructive" : "primary"}
          onClick={onConfirm}
        >
          {action}
        </Button>
      </div>
    </Panel>
  );
}
