import {
  CalendarDays,
  CircleCheck,
  Copy,
  Folder,
  Hourglass,
  Inbox,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";

import { SETTINGS_PAGE } from "@/lib/auth/protocol";

export interface Screen {
  href: string;
  label: string;
  /** For the tabs of the iPhone, which are narrow. */
  shortLabel?: string;
  icon: LucideIcon;
}

export const TODAY: Screen = { href: "/", label: "Aujourd’hui", icon: Sun };
export const INBOX: Screen = {
  href: "/boite-de-reception",
  label: "Boîte de réception",
  shortLabel: "Boîte",
  icon: Inbox,
};
export const UPCOMING: Screen = {
  href: "/a-venir",
  label: "À venir",
  icon: CalendarDays,
};
export const WAITING: Screen = {
  href: "/en-attente",
  label: "En attente",
  icon: Hourglass,
};
export const DONE: Screen = {
  href: "/termines",
  label: "Terminés",
  icon: CircleCheck,
};
export const PROJECTS: Screen = {
  href: "/projets",
  label: "Projets",
  icon: Folder,
};
/** One project: read by the page of the projects. */
export const projectHref = (id: string): string =>
  `${PROJECTS.href}?id=${encodeURIComponent(id)}`;

export const SETTINGS: Screen = {
  href: SETTINGS_PAGE,
  label: "Réglages",
  icon: Settings,
};
/** Shown only while there is one: in the sidebar, or a banner on mobile. */
export const CONFLICTS: Screen = {
  href: "/conflits",
  label: "Conflits à trier",
  icon: Copy,
};
/** Reached from the header of every screen. */
export const SEARCH_PAGE = "/recherche";

export const SIDEBAR_SCREENS = [
  TODAY,
  INBOX,
  UPCOMING,
  WAITING,
  DONE,
  PROJECTS,
];
/** The tabs of the iPhone; a last one, « Plus », opens the others. */
export const TAB_SCREENS = [TODAY, INBOX, UPCOMING, PROJECTS];
export const MORE_SCREENS = [WAITING, DONE, SETTINGS];

/** Whether `pathname` is this screen, or a page under it. */
export function isCurrent({ href }: Screen, pathname: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}
