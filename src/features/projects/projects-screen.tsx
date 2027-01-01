"use client";

import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { projectHref } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { SpaceShape } from "@/components/app-shell/space-shape";
import { Button } from "@/components/ui/button";
import { leftText, stillLeftText } from "@/features/todos/filter-text";
import { isSpaceShown, isTodoShown, useFilters } from "@/lib/filters";
import { getLocalDb } from "@/lib/local-db/db";
import { createProject } from "@/lib/local-db/gestures";
import {
  readProjectList,
  type ListedProject,
  type PlacedTodo,
} from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import { SPACES } from "@/lib/model/schema";

import { ProjectForm } from "./project-form";
import { ProjectScreen } from "./project-screen";
import { spaceName } from "./project-text";
import { useProjectActions } from "./use-project-actions";

/** The projects, or the one of the address (`?id=`). */
export function ProjectsScreen() {
  const id = useSearchParams().get("id");
  if (id !== null) return <ProjectScreen key={id} id={id} />;
  return (
    <>
      <PageHeader title="Projets" />
      <ProjectList />
    </>
  );
}

function ProjectList() {
  const listed = useLiveQuery(readProjectList);
  const filters = useFilters();
  const router = useRouter();
  const opener = useRef<HTMLButtonElement>(null);
  const [isCreating, setIsCreating] = useState(false);
  if (listed === undefined) return null;

  const shown = listed.filter(({ project }) =>
    isSpaceShown(filters, project.space),
  );
  const archived = shown.filter(({ project }) => project.archived);
  const newButton = (variant: "primary" | "outline") => (
    <Button ref={opener} variant={variant} onClick={() => setIsCreating(true)}>
      <Plus aria-hidden="true" className="size-4 stroke-[1.75]" />
      Nouveau projet
    </Button>
  );
  return (
    <>
      {listed.length === 0 ? (
        <EmptyState title="Aucun projet" action={newButton("primary")}>
          Un projet regroupe des todos Pro ou Perso. Il est facultatif : un todo
          peut vivre sans.
        </EmptyState>
      ) : (
        <div className="grid gap-6 px-4 py-2 lg:max-w-2xl lg:px-0 wide:max-w-none wide:grid-cols-[repeat(2,minmax(0,48rem))] wide:items-start wide:gap-x-10 huge:grid-cols-[repeat(3,minmax(0,48rem))]">
          <div className="col-span-full">{newButton("outline")}</div>
          {SPACES.filter((space) => isSpaceShown(filters, space)).map(
            (space) => (
              <SpaceSection
                key={space}
                title={spaceName(space)}
                items={shown.filter(
                  ({ project }) => project.space === space && !project.archived,
                )}
              />
            ),
          )}
          {archived.length === 0 ? null : <Archived items={archived} />}
        </div>
      )}
      {isCreating ? (
        <ProjectForm
          startSpace={filters.space === "perso" ? "perso" : "pro"}
          projects={listed.map(({ project }) => project)}
          opener={opener}
          onClose={() => setIsCreating(false)}
          onSave={(values) => {
            setIsCreating(false);
            createProject(getLocalDb(), values).then(
              (id) => router.push(projectHref(id)),
              (error: unknown) =>
                console.error("The project was not created", error),
            );
          }}
        />
      ) : null}
    </>
  );
}

/** The todos of a project that the filters count: the priority thins them out. */
function useCountShown() {
  const filters = useFilters();
  return {
    filters,
    countShown: (todos: readonly PlacedTodo[]) =>
      todos.filter((item) => isTodoShown(filters, item)).length,
  };
}

const TITLE = "py-1.5 text-sm font-semibold";

function SpaceSection({
  title,
  items,
}: {
  title: string;
  items: readonly ListedProject[];
}) {
  const { filters, countShown } = useCountShown();
  return (
    <section aria-label={title}>
      <h2 className={TITLE}>{title}</h2>
      {items.length === 0 ? (
        <p className="border-t border-border py-2.5 text-sm text-muted-foreground">
          Aucun projet {title}.
        </p>
      ) : (
        <ul className="border-t border-border">
          {items.map(({ project, open }) => (
            <li key={project.id} className="border-b border-border">
              <Link
                href={projectHref(project.id)}
                className="flex min-h-11 items-center gap-3 hover:bg-accent lg:min-h-10"
              >
                <SpaceShape space={project.space} className="mx-1" />
                <span className="min-w-0 flex-1 py-2 wrap-anywhere">
                  {project.name}
                </span>
                {countShown(open) === 0 ? null : (
                  <span className="flex-none text-sm text-muted-foreground tabular-nums">
                    {leftText(filters, countShown(open))}
                  </span>
                )}
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 flex-none text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Archived({ items }: { items: readonly ListedProject[] }) {
  const { setArchived } = useProjectActions();
  const { filters, countShown } = useCountShown();
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <section aria-label="Archivés">
      <h2 className="text-sm font-semibold">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-h-11 w-full items-center lg:min-h-9 wide:min-h-8"
        >
          <span>
            Archivés{" "}
            <span className="ml-1 font-normal text-muted-foreground">
              {items.length}
            </span>
          </span>
          <Chevron
            aria-hidden="true"
            className="ml-1 size-4 text-muted-foreground"
          />
        </button>
      </h2>
      {isOpen ? (
        <ul className="border-t border-border">
          {items.map(({ project, open }) => (
            <li
              key={project.id}
              className="flex items-center gap-3 border-b border-border py-2.5"
            >
              <SpaceShape space={project.space} className="mx-1" />
              <Link
                href={projectHref(project.id)}
                className="group flex min-h-11 min-w-0 flex-1 flex-col justify-center wrap-anywhere lg:min-h-0"
              >
                <span className="font-medium group-hover:underline">
                  {project.name}
                </span>
                <span className="text-sm text-muted-foreground">
                  {stillLeftText(filters, countShown(open))}
                </span>
              </Link>
              <Button
                variant="outline"
                aria-label={`Désarchiver ${project.name}`}
                onClick={() => setArchived(project, false)}
              >
                Désarchiver
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
