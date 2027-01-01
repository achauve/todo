"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import {
  CalendarArrowDown,
  CalendarDays,
  CalendarPlus,
  CalendarX2,
  ChevronRight,
  Folder,
  Sun,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { SpaceShape } from "@/components/app-shell/space-shape";
import { DateCalendar } from "@/components/date-calendar";
import { formatDay } from "@/lib/dates/format";
import type { CivilDate } from "@/lib/model/civil-date";
import type { Project } from "@/lib/model/schema";
import { cn } from "@/lib/utils";

import {
  HEAD,
  LAST_OPTION,
  OPTION,
  OPTION_ICON,
  POSITIONER,
  SHEET,
} from "./menu-styles";
import { nextWeekOf, tomorrowOf } from "./postpone";

const INTO_PROJECT = "Ranger dans un projet";

function Heading({ title, detail }: { title: string; detail: string }) {
  return (
    <>
      <span className="block text-[0.9375rem]/5 font-semibold">{title}</span>
      <span className="block truncate text-sm/5 text-muted-foreground">
        {detail}
      </span>
    </>
  );
}

function Option({
  icon: Icon,
  label,
  detail,
  className,
  onSelect,
}: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  className?: string;
  onSelect: () => void;
}) {
  return (
    <Menu.Item onClick={onSelect} className={cn(OPTION, className)}>
      <Icon aria-hidden="true" className={OPTION_ICON} />
      <span className="flex-1">{label}</span>
      {detail === undefined ? null : (
        <span className="text-sm text-muted-foreground tabular-nums lg:text-[0.8125rem]">
          {detail}
        </span>
      )}
    </Menu.Item>
  );
}

/** What a todo can also be given in this menu: a project. */
export interface ProjectChoice {
  /** In the order they are offered. */
  projects: readonly Project[];
  onSelect: (project: Project) => void;
}

function ProjectOptions({
  detail,
  choice: { projects, onSelect },
}: {
  detail: string;
  choice: ProjectChoice;
}) {
  const group = useRef<HTMLDivElement>(null);
  // The option pressed is gone, and the focus with it.
  useEffect(() => {
    group.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, []);
  return (
    <Menu.Group ref={group}>
      <Menu.GroupLabel className={HEAD}>
        <Heading title={INTO_PROJECT} detail={detail} />
      </Menu.GroupLabel>
      <div className="max-h-[60dvh] overflow-y-auto lg:max-h-80">
        {projects.map((project) => (
          <Menu.Item
            key={project.id}
            onClick={() => onSelect(project)}
            className={OPTION}
          >
            <SpaceShape space={project.space} className="mx-1 lg:mx-0.75" />
            <span className="min-w-0 flex-1 truncate">{project.name}</span>
            <span className="sr-only">
              {project.space === "pro" ? "(Pro)" : "(Perso)"}
            </span>
          </Menu.Item>
        ))}
      </div>
    </Menu.Group>
  );
}

/**
 * « Reporter »: the other dates of one or several todos. A sheet from the
 * bottom of the screen on mobile, a menu hung to its button on desktop.
 */
export function PostponeMenu({
  label,
  title,
  detail,
  today,
  plannedOn,
  projectChoice,
  alignOffset = 0,
  triggerRef,
  triggerClassName,
  children,
  onPostpone,
}: {
  /** Name of the button. Its content when left out. */
  label?: string;
  title: string;
  detail: string;
  today: CivilDate;
  /** The day it has, for one todo; null when there is none to remove. */
  plannedOn: CivilDate | null;
  projectChoice?: ProjectChoice;
  /** From the right edge of the button, on desktop. */
  alignOffset?: number;
  /** To open it from elsewhere, with a click. */
  triggerRef?: RefObject<HTMLButtonElement | null>;
  triggerClassName?: string;
  /** What the button shows. */
  children: ReactNode;
  onPostpone: (date: CivilDate | null) => void;
}) {
  const [isPicking, setIsPicking] = useState(false);
  const [isInProjects, setIsInProjects] = useState(false);
  const ownTrigger = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? ownTrigger;
  const tomorrow = tomorrowOf(today);
  const nextWeek = nextWeekOf(today);
  return (
    <>
      <Menu.Root
        onOpenChange={(isOpen) => {
          if (isOpen) setIsInProjects(false);
        }}
      >
        <Menu.Trigger
          ref={trigger}
          aria-label={label}
          className={triggerClassName}
        >
          {children}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Backdrop className="fixed inset-0 z-20 max-lg:bg-overlay" />
          <Menu.Positioner
            side="bottom"
            align="end"
            sideOffset={4}
            alignOffset={alignOffset}
            className={POSITIONER}
          >
            {/* Closed for the calendar, which takes the focus itself. */}
            <Menu.Popup
              finalFocus={() => (isPicking ? false : trigger.current)}
              className={cn(SHEET, "lg:w-72 lg:p-1")}
            >
              {isInProjects && projectChoice ? (
                <ProjectOptions detail={detail} choice={projectChoice} />
              ) : (
                <Menu.Group>
                  <Menu.GroupLabel className={HEAD}>
                    <Heading title={title} detail={detail} />
                  </Menu.GroupLabel>
                  <Option
                    icon={Sun}
                    label="Aujourd’hui"
                    detail={formatDay(today, today, "compact")}
                    onSelect={() => onPostpone(today)}
                  />
                  <Option
                    icon={CalendarArrowDown}
                    label="Demain"
                    detail={formatDay(tomorrow, today, "compact")}
                    onSelect={() => onPostpone(tomorrow)}
                  />
                  <Option
                    icon={CalendarDays}
                    label="Semaine prochaine"
                    detail={formatDay(nextWeek, today, "compact")}
                    onSelect={() => onPostpone(nextWeek)}
                  />
                  <Option
                    icon={CalendarPlus}
                    label="Choisir une date"
                    onSelect={() => setIsPicking(true)}
                  />
                  {plannedOn === null ? null : (
                    <Option
                      icon={CalendarX2}
                      label="Retirer la date"
                      className={LAST_OPTION}
                      onSelect={() => onPostpone(null)}
                    />
                  )}
                  {!projectChoice?.projects.length ? null : (
                    <Menu.Item
                      closeOnClick={false}
                      onClick={() => setIsInProjects(true)}
                      className={cn(OPTION, LAST_OPTION)}
                    >
                      <Folder aria-hidden="true" className={OPTION_ICON} />
                      <span className="flex-1">{INTO_PROJECT}</span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 text-muted-foreground"
                      />
                    </Menu.Item>
                  )}
                </Menu.Group>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Dialog.Root open={isPicking} onOpenChange={setIsPicking}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-20 bg-overlay" />
          <Dialog.Popup
            finalFocus={trigger}
            className={cn(
              SHEET,
              "fixed inset-x-0 bottom-0 z-21 lg:inset-x-auto lg:top-28 lg:bottom-auto lg:left-1/2 lg:w-76 lg:-translate-x-1/2 lg:pb-2",
            )}
          >
            <Dialog.Title className="border-b border-border px-4 pt-3 pb-2.5">
              <Heading title={title} detail={detail} />
            </Dialog.Title>
            <DateCalendar
              today={today}
              value={plannedOn}
              autoFocus
              className="px-3 py-1 lg:px-4 lg:py-1.5"
              onSelect={(date) => {
                setIsPicking(false);
                onPostpone(date);
              }}
            />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
