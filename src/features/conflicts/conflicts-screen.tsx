"use client";

import { useId, useLayoutEffect, useRef } from "react";

import { EmptyState } from "@/components/app-shell/empty-state";
import { CONFLICTS } from "@/components/app-shell/navigation";
import { PageHeader } from "@/components/app-shell/page-header";
import { SpaceShape } from "@/components/app-shell/space-shape";
import { Button } from "@/components/ui/button";
import { useUndo } from "@/components/undo";
import { useToday } from "@/lib/dates/use-today";
import {
  readConflicts,
  sortConflict,
  undoChoice,
  type Choice,
  type Conflict,
  type Version,
} from "@/lib/local-db/conflicts";
import { getLocalDb } from "@/lib/local-db/db";
import { useLiveQuery } from "@/lib/local-db/use-live-query";
import type { CivilDate } from "@/lib/model/civil-date";
import { cn } from "@/lib/utils";

import {
  canKeepAll,
  fieldsOf,
  isRenamed,
  kindText,
  nameOf,
  versionsOf,
  whenText,
  type Field,
} from "./conflict-text";

const keyOf = (conflict: Conflict) => versionsOf(conflict)[0]!.row.id;

type Choose = (conflict: Conflict, choice: Choice, text: string) => void;

/** What two devices changed without knowing: the person keeps what they want. */
export function ConflictsScreen() {
  return (
    <>
      <PageHeader
        title={CONFLICTS.label}
        hasFilter={false}
        hasConflicts={false}
      />
      <ConflictList />
    </>
  );
}

function ConflictList() {
  const today = useToday();
  const conflicts = useLiveQuery(readConflicts);
  const { showUndo } = useUndo();
  const region = useRef<HTMLDivElement>(null);
  /** The conflict just sorted out: the next one takes its place. */
  const sorted = useRef<{ key: string; index: number } | null>(null);

  // The button pressed leaves with its conflict: the focus goes to the next.
  useLayoutEffect(() => {
    if (sorted.current === null) return;
    const { key, index } = sorted.current;
    // A sync may change the list before the choice is written.
    if (conflicts?.some((conflict) => keyOf(conflict) === key)) return;
    const headings = region.current?.querySelectorAll("h2") ?? [];
    const next =
      headings[Math.min(index, headings.length - 1)] ?? region.current;
    sorted.current = null;
    next?.focus();
  }, [conflicts]);

  if (conflicts === undefined) return null;

  const choose: Choose = (conflict, choice, text) => {
    const db = getLocalDb();
    sorted.current = {
      key: keyOf(conflict),
      index: conflicts.indexOf(conflict),
    };
    sortConflict(db, conflict, choice).then(
      (undoing) => showUndo({ text, undo: () => undoChoice(db, undoing) }),
      (error: unknown) => {
        sorted.current = null;
        console.error("The choice was not written", error);
      },
    );
  };
  return (
    <div ref={region} tabIndex={-1} className="outline-none">
      {conflicts.length === 0 ? (
        <EmptyState title="Rien à trier" isComplete>
          Si deux appareils modifient la même chose sans se voir, les deux
          versions s’affichent ici.
        </EmptyState>
      ) : (
        <>
          <p className="px-4 pt-1 pb-3 text-sm text-muted-foreground lg:px-0 lg:text-[0.8125rem]/4.5">
            Deux appareils ont modifié la même chose sans se voir. Rien n’a été
            écrasé : choisissez quoi garder, quand vous voulez.
          </p>
          <div className="huge:grid huge:grid-cols-[repeat(auto-fill,minmax(44rem,1fr))] huge:items-start huge:gap-x-10 huge:gap-y-4">
            {conflicts.map((conflict) => (
              <ConflictSection
                key={keyOf(conflict)}
                conflict={conflict}
                today={today}
                choose={choose}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ConflictSection({
  conflict,
  today,
  choose,
}: {
  conflict: Conflict;
  today: CivilDate;
  choose: Choose;
}) {
  const id = useId();
  const versions = versionsOf(conflict);
  const fields = fieldsOf(conflict, today);
  const [{ space }] = versions as [Version];
  const name = nameOf(versions[0]!);
  const isProject = conflict.table === "projects";
  const isAlone = versions.length === 1;
  const what = isProject ? "projet" : "todo";
  const count = versions.length === 2 ? "deux" : versions.length;
  return (
    <section
      aria-labelledby={id}
      className="border-t border-border p-4 lg:px-0"
    >
      <h2
        id={id}
        tabIndex={-1}
        className="text-[1.0625rem]/5.5 font-semibold wrap-anywhere"
      >
        {space === null ? null : (
          <SpaceShape
            space={space}
            isFilled
            className="mr-2 inline-block align-[-0.0625rem]"
          />
        )}
        {name}
      </h2>
      <p className="mt-0.5 mb-3 text-sm text-muted-foreground">
        {kindText(conflict)}
      </p>
      <div className="grid gap-3 lg:max-w-208 lg:grid-cols-2">
        {versions.map((version, index) => (
          <VersionCard
            key={version.row.id}
            title={
              isAlone
                ? "Version conservée"
                : version === conflict.inPlace
                  ? "Version en place"
                  : "Version mise de côté"
            }
            when={whenText(version, today)}
            fields={fields[index]!}
            action={
              isAlone
                ? `Garder le ${what}`
                : isRenamed(conflict)
                  ? "Garder ce nom"
                  : "Garder celle-ci"
            }
            onKeep={() =>
              choose(
                conflict,
                { keepId: version.row.id },
                isAlone
                  ? `${isProject ? "Projet" : "Todo"} gardé : ${name}`
                  : `Version gardée : ${nameOf(version)}`,
              )
            }
          />
        ))}
      </div>
      {isAlone ? (
        <Button
          variant="ghost"
          className="mt-1 -ml-3.5"
          onClick={() => choose(conflict, "none", `Supprimé : ${name}`)}
        >
          Supprimer le {what}
        </Button>
      ) : canKeepAll(conflict) ? (
        <Button
          variant="ghost"
          className="mt-1 -ml-3.5"
          onClick={() =>
            choose(conflict, "all", `Les ${count} ${what}s sont gardés`)
          }
        >
          Garder les {count} {what}s
        </Button>
      ) : null}
    </section>
  );
}

function VersionCard({
  title,
  when,
  fields,
  action,
  onKeep,
}: {
  title: string;
  when: string | null;
  fields: Field[];
  action: string;
  onKeep: () => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-border p-3">
      <h3
        id={`${id}-title`}
        className="text-[0.9375rem]/5 font-semibold lg:text-sm"
      >
        {title}
      </h3>
      {when === null ? null : (
        <p className="text-[0.8125rem]/4.5 text-muted-foreground">{when}</p>
      )}
      <dl className="mt-2 mb-3 flex-1">
        {fields.map(({ label, value, isDifferent }) => (
          <div
            key={label}
            className={cn(
              "-mx-1.5 flex gap-3 rounded-sm px-1.5 py-1 text-[0.9375rem]/5 lg:text-sm/5",
              isDifferent && "bg-secondary",
            )}
          >
            <dt className="w-18 flex-none text-muted-foreground">{label}</dt>
            <dd
              className={cn(
                "min-w-0 wrap-anywhere whitespace-pre-line",
                isDifferent && "font-semibold",
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <Button
        id={`${id}-keep`}
        // Which version, for someone who does not see the frame.
        aria-labelledby={`${id}-keep ${id}-title`}
        variant="outline"
        className="lg:self-start"
        onClick={onKeep}
      >
        {action}
      </Button>
    </div>
  );
}
