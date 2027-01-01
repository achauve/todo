"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Archive,
  ArchiveRestore,
  CircleCheck,
  Ellipsis,
  Pencil,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { PROJECTS } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { ConfirmDialog } from "@/components/panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { useUndo } from "@/components/undo";
import { useOpenCapture } from "@/features/capture/capture-context";
import { countOpen } from "@/features/todos/day-groups";
import { nothingText } from "@/features/todos/filter-text";
import { MaskedEmptyState, MaskedHint } from "@/features/todos/masked-hint";
import {
  HEAD,
  LAST_OPTION,
  OPTION,
  OPTION_ICON,
  POSITIONER,
  SHEET,
} from "@/features/todos/menu-styles";
import { TodoGroup, TodoList } from "@/features/todos/todo-list";
import type { Mark } from "@/features/todos/todo-row";
import { countAll, useFiltered } from "@/features/todos/use-filtered";
import { useTodoActions } from "@/features/todos/use-todo-actions";
import { formatPastDay } from "@/lib/dates/format";
import { localToday, useToday } from "@/lib/dates/use-today";
import type { LocalDb } from "@/lib/local-db/db";
import { readProject, type PlacedTodo } from "@/lib/local-db/reads";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import { useProjects } from "@/lib/local-db/use-projects";
import type { Project } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import { ProjectForm } from "./project-form";
import { groupProject } from "./project-groups";
import {
  archiveText,
  deleteText,
  summaryText,
  type ProjectCounts,
} from "./project-text";
import { useProjectActions } from "./use-project-actions";

/** One project and its todos, whatever their state. */
export function ProjectScreen({ id }: { id: string }) {
  const read = useLiveQuery(
    useCallback((db: LocalDb) => readProject(db, id), [id]),
  );
  if (read === undefined) return null;
  if (read === null) {
    return (
      <>
        <PageHeader title="Projets" hasFilter={false} />
        <EmptyState
          title="Ce projet n’existe plus"
          action={
            <Link
              href={PROJECTS.href}
              className={buttonVariants({ variant: "outline" })}
            >
              Voir les projets
            </Link>
          }
        >
          Il a été supprimé, ou n’est pas encore arrivé sur cet appareil.
        </EmptyState>
      </>
    );
  }
  const { project, todos } = read;
  return (
    <>
      <PageHeader
        title={project.name}
        project={project}
        hasSearch={false}
        action={<ProjectMenu project={project} todos={todos} />}
      />
      <ProjectTodos project={project} todos={todos} />
    </>
  );
}

function ProjectTodos({
  project,
  todos,
}: {
  project: Project;
  todos: readonly PlacedTodo[];
}) {
  const today = useToday();
  const { heldIds } = useUndo();
  const actions = useTodoActions(today);
  const openCapture = useOpenCapture();
  const { shown, masked } = useFiltered(todos, {
    count: countAll,
    isInProject: true,
  });
  if (todos.length === 0 && project.archived) {
    // Quick capture puts nothing in an archived project.
    return (
      <EmptyState title="Aucun todo dans ce projet">
        Il est archivé : désarchivez-le pour y ajouter des todos.
      </EmptyState>
    );
  }
  if (todos.length === 0) {
    return (
      <EmptyState
        title="Aucun todo dans ce projet"
        action={
          <Button
            variant="outline"
            aria-haspopup="dialog"
            onClick={(event) => openCapture(event.currentTarget)}
          >
            Ajouter un todo
          </Button>
        }
      >
        Ajoutez-en un ici : il sera rangé dans le projet, sans date.
      </EmptyState>
    );
  }
  if (shown.length === 0) {
    return (
      <MaskedEmptyState
        title={`${nothingText(masked.filters)} dans ce projet`}
        masked={masked}
      />
    );
  }
  const { open, waiting, done } = groupProject(shown, heldIds);
  const mark = ({ todo }: PlacedTodo): Mark | undefined =>
    todo.status === "done"
      ? {
          icon: CircleCheck,
          label: "Fait",
          text: formatPastDay(localToday(new Date(todo.statusAt)), today),
        }
      : undefined;
  const row = { today, actions, mark, menu: null, hasProject: false };
  return (
    <>
      <TodoList headings={["", "Prévu ou fait", "Échéance"]}>
        {open.length === 0 ? null : (
          <TodoGroup
            title="À faire"
            count={countOpen(open)}
            items={open}
            {...row}
          />
        )}
        {waiting.length === 0 ? null : (
          <TodoGroup
            title="En attente"
            count={waiting.length}
            items={waiting}
            quick={{
              label: "Reprendre",
              isAlways: true,
              onSelect: actions.resume,
            }}
            {...row}
          />
        )}
        {done.length === 0 ? null : (
          <TodoGroup
            title="Terminés"
            count={done.length}
            items={done}
            isHistory
            {...row}
          />
        )}
      </TodoList>
      <MaskedHint masked={masked} />
    </>
  );
}

type Asked = "form" | "archive" | "delete";

function ProjectMenu({
  project,
  todos,
}: {
  project: Project;
  todos: readonly PlacedTodo[];
}) {
  const router = useRouter();
  const actions = useProjectActions();
  const projects = useProjects();
  const trigger = useRef<HTMLButtonElement>(null);
  const [asked, setAsked] = useState<Asked | null>(null);

  const count = (status: PlacedTodo["todo"]["status"]) =>
    todos.filter(({ todo }) => todo.status === status).length;
  const counts: ProjectCounts = {
    open: count("open"),
    waiting: count("waiting"),
    done: count("done"),
  };
  const left = archiveText(counts);

  const close = () => setAsked(null);
  const archive = () => {
    close();
    actions.setArchived(project, true);
    router.push(PROJECTS.href);
  };
  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          ref={trigger}
          aria-label="Actions du projet"
          className="grid size-11 flex-none place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground data-popup-open:bg-accent data-popup-open:text-foreground lg:size-8"
        >
          <Ellipsis aria-hidden="true" className="size-5 stroke-[1.75]" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Backdrop className="fixed inset-0 z-20 max-lg:bg-overlay" />
          <Menu.Positioner
            side="bottom"
            align="end"
            sideOffset={4}
            className={POSITIONER}
          >
            {/* Closed for a dialog, which takes the focus itself. */}
            <Menu.Popup
              finalFocus={() => (asked === null ? trigger.current : false)}
              className={cn(SHEET, "lg:w-72 lg:p-1")}
            >
              <Menu.Group>
                <Menu.GroupLabel className={HEAD}>
                  <span className="block font-semibold wrap-anywhere">
                    {project.name}
                  </span>
                  <span className="block text-sm text-muted-foreground lg:text-[0.8125rem]">
                    {summaryText(counts)}
                  </span>
                </Menu.GroupLabel>
                <Action
                  icon={Pencil}
                  label="Renommer ou changer d’espace"
                  onSelect={() => setAsked("form")}
                />
                {project.archived ? (
                  <Action
                    icon={ArchiveRestore}
                    label="Désarchiver"
                    onSelect={() => actions.setArchived(project, false)}
                  />
                ) : (
                  <Action
                    icon={Archive}
                    label="Archiver"
                    onSelect={() =>
                      left === null ? archive() : setAsked("archive")
                    }
                  />
                )}
                <Action
                  icon={Trash2}
                  label="Supprimer"
                  isDestructive
                  onSelect={() => setAsked("delete")}
                />
              </Menu.Group>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {asked === "form" ? (
        <ProjectForm
          project={project}
          startSpace={project.space}
          projects={projects?.values() ?? []}
          opener={trigger}
          onClose={close}
          onSave={(values) => {
            close();
            actions.change(project, values);
          }}
        />
      ) : null}
      {asked === "archive" && left !== null ? (
        <ConfirmDialog
          title={`Archiver ${project.name} ?`}
          text={left}
          action="Archiver"
          onConfirm={archive}
          opener={trigger}
          onClose={close}
        />
      ) : null}
      {asked === "delete" ? (
        <ConfirmDialog
          title={`Supprimer ${project.name} ?`}
          text={deleteText(counts, project.space)}
          action="Supprimer le projet"
          isDestructive
          onConfirm={() => {
            close();
            actions.remove(project);
            router.push(PROJECTS.href);
          }}
          opener={trigger}
          onClose={close}
        />
      ) : null}
    </>
  );
}

function Action({
  icon: Icon,
  label,
  isDestructive = false,
  onSelect,
}: {
  icon: LucideIcon;
  label: string;
  isDestructive?: boolean;
  onSelect: () => void;
}) {
  return (
    <Menu.Item
      onClick={onSelect}
      className={cn(
        OPTION,
        isDestructive && cn(LAST_OPTION, "text-destructive"),
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(OPTION_ICON, isDestructive && "text-destructive")}
      />
      {label}
    </Menu.Item>
  );
}
