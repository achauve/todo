"use client";

import { TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import {
  Panel,
  PANEL_ACTIONS,
  PANEL_TEXT,
  type Opener,
} from "@/components/panel";
import { SpacePicker } from "@/components/space-picker";
import { Button } from "@/components/ui/button";
import { isListed } from "@/lib/local-db/reads";
import {
  PROJECT_NAME_MAX_LENGTH,
  type Project,
  type Space,
} from "@/lib/model/schema";

import { spaceName } from "./project-text";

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
        <p className={PANEL_TEXT}>
          {project === undefined
            ? "Les todos rangés dans un projet prennent son espace."
            : "Si vous changez l’espace, ses todos suivent."}
        </p>
        <div className={PANEL_ACTIONS}>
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
