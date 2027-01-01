"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";

import {
  HEAD,
  LAST_OPTION,
  MENU_INSET,
  OPTION,
  OPTION_ICON,
  POSITIONER,
  SHEET,
} from "@/features/todos/menu-styles";
import { PRIORITY_HINTS, PriorityMark } from "@/features/todos/priority-mark";
import { PRIORITIES, type Priority } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

/** The priority of a todo: another one, or none. */
export function PriorityMenu({
  current,
  triggerClassName,
  children,
  onSelect,
}: {
  current: Priority | null;
  triggerClassName: string;
  /** What the button shows. */
  children: ReactNode;
  onSelect: (priority: Priority | null) => void;
}) {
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
            <Menu.RadioGroup value={current}>
              <Menu.GroupLabel className={HEAD}>
                <span className="block font-semibold">Priorité</span>
                <span className="block text-sm text-muted-foreground lg:text-[0.8125rem]">
                  Elle donne l’ordre dans chaque groupe.
                </span>
              </Menu.GroupLabel>
              {[...PRIORITIES, null].map((priority) => (
                <Menu.RadioItem
                  key={priority}
                  value={priority}
                  closeOnClick
                  onClick={() => {
                    if (priority !== current) onSelect(priority);
                  }}
                  className={cn(
                    OPTION,
                    "aria-checked:bg-accent",
                    priority === null && LAST_OPTION,
                  )}
                >
                  {priority === null ? (
                    <X aria-hidden="true" className={cn(OPTION_ICON, "mx-1")} />
                  ) : (
                    <PriorityMark priority={priority} />
                  )}
                  {/* The space parts them when they are read out. */}{" "}
                  <span className="min-w-0 flex-1">
                    {priority === null
                      ? "Sans priorité"
                      : PRIORITY_HINTS[priority]}
                  </span>
                  {priority === current ? (
                    <Check aria-hidden="true" className="size-4" />
                  ) : null}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
