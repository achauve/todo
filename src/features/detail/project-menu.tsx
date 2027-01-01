"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";

import { SpaceShape } from "@/components/app-shell/space-shape";
import {
  HEAD,
  LAST_OPTION,
  MENU_INSET,
  OPTION,
  OPTION_ICON,
  POSITIONER,
  SHEET,
} from "@/features/todos/menu-styles";
import type { Project } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

/** The project of a todo: another one, or none. */
export function ProjectMenu({
  projects,
  current,
  triggerClassName,
  children,
  onSelect,
}: {
  projects: readonly Project[];
  current: Project | null;
  triggerClassName: string;
  /** What the button shows. */
  children: ReactNode;
  onSelect: (project: Project | null) => void;
}) {
  // An archived project is offered to the todos it still has only.
  const choices =
    current === null || projects.some(({ id }) => id === current.id)
      ? projects
      : [current, ...projects];
  return (
    <Menu.Root>
      <Menu.Trigger className={triggerClassName}>{children}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Backdrop className="fixed inset-0 z-20 max-lg:bg-overlay" />
        <Menu.Positioner
          side="bottom"
          align="end"
          sideOffset={4}
          alignOffset={MENU_INSET}
          className={POSITIONER}
        >
          <Menu.Popup className={cn(SHEET, "lg:w-72 lg:p-1")}>
            <Menu.RadioGroup value={current?.id ?? null}>
              <Menu.GroupLabel className={HEAD}>
                <span className="block font-semibold">Projet</span>
                <span className="block text-sm text-muted-foreground lg:text-[0.8125rem]">
                  L’espace du projet devient celui du todo.
                </span>
              </Menu.GroupLabel>
              <div className="max-h-[60dvh] overflow-y-auto lg:max-h-80">
                {choices.map((project) => {
                  const isCurrent = project.id === current?.id;
                  return (
                    <Menu.RadioItem
                      key={project.id}
                      value={project.id}
                      closeOnClick
                      onClick={() => {
                        if (!isCurrent) onSelect(project);
                      }}
                      className={OPTION}
                    >
                      <SpaceShape
                        space={project.space}
                        isFilled={isCurrent}
                        className="mx-1 lg:mx-0.75"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {project.name}
                      </span>
                      <span className="sr-only">
                        {project.space === "pro" ? "(Pro)" : "(Perso)"}
                      </span>
                      {isCurrent ? (
                        <Check aria-hidden="true" className="size-4" />
                      ) : null}
                    </Menu.RadioItem>
                  );
                })}
              </div>
            </Menu.RadioGroup>
            {current === null ? null : (
              <Menu.Item
                onClick={() => onSelect(null)}
                className={cn(OPTION, LAST_OPTION)}
              >
                <X aria-hidden="true" className={OPTION_ICON} />
                Sans projet
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
