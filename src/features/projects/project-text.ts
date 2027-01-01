import type { Space } from "@/lib/model/schema";

/** How many todos a project has, by state. */
export interface ProjectCounts {
  open: number;
  waiting: number;
  done: number;
}

export const spaceName = (space: Space) => (space === "pro" ? "Pro" : "Perso");

const todos = (count: number) => `${count} ${count > 1 ? "todos" : "todo"}`;

/** « 3 todos à faire, 1 en attente »; null when nothing is left to do. */
function leftToDo(
  { open, waiting }: ProjectCounts,
  separator: string,
): string | null {
  if (open === 0 && waiting === 0) return null;
  if (waiting === 0) return `${todos(open)} à faire`;
  if (open === 0) return `${todos(waiting)} en attente`;
  return `${todos(open)} à faire${separator}${waiting} en attente`;
}

export const summaryText = (counts: ProjectCounts): string =>
  leftToDo(counts, ", ") ?? "Rien à faire";

/** What archiving leaves; null when it leaves nothing, and asks nothing. */
export function archiveText(counts: ProjectCounts): string | null {
  const left = leftToDo(counts, " et ");
  if (left === null) return null;
  const many = counts.open + counts.waiting > 1;
  return `Il lui reste ${left}. ${many ? "Ils resteront visibles" : "Il restera visible"} dans Aujourd’hui, À venir, En attente et la recherche.`;
}

export function deleteText(counts: ProjectCounts, space: Space): string {
  const count = counts.open + counts.waiting + counts.done;
  if (count === 0) return "Il ne contient aucun todo.";
  const where = `en ${spaceName(space)}, sans projet`;
  return count === 1
    ? `Son todo n’est pas supprimé. Il reste ${where}.`
    : `Ses ${count} todos ne sont pas supprimés. Ils restent ${where}.`;
}
