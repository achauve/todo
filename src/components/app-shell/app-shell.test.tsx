import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { PwaContext, type Pwa } from "@/components/pwa/pwa-provider";
import { localToday } from "@/lib/dates/use-today";
import { getLocalDb } from "@/lib/local-db/db";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import {
  clearFilters,
  setSpaceFilter,
  togglePriorityFilter,
} from "@/lib/filters";
import type { SyncState, SyncStatus } from "@/lib/sync/engine";

import { AppShell } from "./app-shell";
import { PageHeader } from "./page-header";

const router = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => router.pathname,
  useSearchParams: () => new URLSearchParams(router.search),
}));

/** A sync whose state the test chooses, and a queue of its own. */
const sync = vi.hoisted(() => ({
  status: "synced" as SyncStatus,
  pending: 0,
  listeners: new Set<() => void>(),
}));
vi.mock("@/lib/sync/hooks", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useSyncState: (): SyncState => ({
      status: useSyncExternalStore(
        (listener) => {
          sync.listeners.add(listener);
          return () => sync.listeners.delete(listener);
        },
        () => sync.status,
      ),
      lastSyncedAt: null,
    }),
  };
});
vi.mock("@/lib/local-db/mutations", async (original) => ({
  ...(await original<typeof import("@/lib/local-db/mutations")>()),
  countPendingGestures: async () => sync.pending,
}));

const change = (status: SyncStatus) =>
  act(() => {
    sync.status = status;
    for (const listener of sync.listeners) listener();
  });

function show(pwa: Partial<Pwa> = {}) {
  const value: Pwa = {
    isUpdateReady: false,
    isUpdating: false,
    hasUpdateFailed: false,
    applyUpdate: vi.fn(),
    checkForUpdate: vi.fn(),
    installMode: "none",
    promptInstall: vi.fn(),
    ...pwa,
  };
  render(
    <PwaContext value={value}>
      <AppShell>
        <PageHeader title="Écran" />
      </AppShell>
    </PwaContext>,
  );
  return value;
}

/** jsdom applies no style sheet: both navigations are there. */
const sidebar = () => screen.getByRole("complementary");
const tabs = () => screen.getAllByRole("navigation", { name: "Écrans" })[1]!;

/** Makes the window wide: jsdom has no `matchMedia`. */
let widen: () => void;

beforeEach(() => {
  const media = Object.assign(new EventTarget(), { matches: false });
  widen = () => {
    media.matches = true;
    media.dispatchEvent(new Event("change"));
  };
  vi.stubGlobal("matchMedia", () => media);
  router.pathname = "/";
  router.search = "";
  sync.status = "synced";
  sync.pending = 0;
  window.localStorage.clear();
});

it("marks the current screen in the sidebar and in the tabs", () => {
  router.pathname = "/a-venir";
  show();
  for (const navigation of [sidebar(), tabs()]) {
    const current = within(navigation)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["À venir"]);
  }
});

it("reaches from « Plus » the screens that have no tab, and marks it", () => {
  router.pathname = "/termines";
  show();
  const more = within(tabs()).getByRole("button", { name: "Plus" });
  expect(more).toHaveAttribute("aria-current", "true");
  fireEvent.click(more);
  const menu = screen.getByRole("dialog", { name: "Plus d’écrans" });
  expect(
    within(menu)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")),
  ).toEqual(["/en-attente", "/termines", "/reglages"]);
  expect(within(menu).getByText("À jour")).toBeVisible();
});

it("closes « Plus » when the window gets wide enough for the sidebar", async () => {
  show();
  fireEvent.click(within(tabs()).getByRole("button", { name: "Plus" }));
  expect(screen.getByRole("dialog")).toBeVisible();
  act(() => widen());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("has the same filter at both places", () => {
  show();
  const [first, second] = screen.getAllByRole("button", { name: "Pro" });
  fireEvent.click(first!);
  expect(second).toHaveAttribute("aria-pressed", "true");
});

it("says that the device is offline, and how much waits", async () => {
  sync.status = "offline";
  sync.pending = 2;
  show();
  const banner = await within(screen.getByRole("main")).findByText(
    "Hors ligne. 2 modifications à envoyer.",
  );
  expect(banner.closest('[role="status"]')).not.toBeNull();
  expect(
    within(sidebar()).getByText("Hors ligne, 2 à envoyer"),
  ).toBeInTheDocument();
});

it("keeps saying it while the next sync tries", () => {
  sync.status = "offline";
  show();
  change("syncing");
  expect(within(sidebar()).getByText("Hors ligne")).toBeInTheDocument();
  change("synced");
  expect(within(sidebar()).queryByText("Hors ligne")).toBeNull();
  expect(within(sidebar()).getByText("À jour")).toBeInTheDocument();
});

it("does not say « À jour » before a first sync ends", () => {
  sync.status = "syncing";
  show();
  expect(within(sidebar()).getByText("Synchronisation…")).toBeInTheDocument();
});

it("is not up to date as long as a gesture waits", async () => {
  sync.pending = 1;
  show();
  await waitFor(() =>
    expect(within(sidebar()).queryByText("À jour")).toBeNull(),
  );
  expect(within(sidebar()).getByText("Synchronisation…")).toBeInTheDocument();
});

it("looks for a new version once the server refuses this one", () => {
  const { checkForUpdate, applyUpdate } = show();
  expect(checkForUpdate).not.toHaveBeenCalled();
  change("outdated");
  expect(checkForUpdate).toHaveBeenCalledTimes(1);
  change("syncing");
  expect(screen.getByText("Mise à jour requise.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Mettre à jour" }));
  expect(applyUpdate).toHaveBeenCalledTimes(1);
});

it("has the projects of the filter in the sidebar, and marks the open one", async () => {
  const { projects } = getLocalDb();
  const open = sampleProject({ name: "Vacances", space: "perso" });
  await projects.bulkAdd([
    open,
    sampleProject({ name: "Budget", space: "pro" }),
    sampleProject({ name: "Ancien", archived: true }),
  ]);
  router.pathname = "/projets";
  router.search = `id=${open.id}`;
  show();
  const list = await within(sidebar()).findByRole("list", { name: "Projets" });
  const names = () =>
    within(list)
      .getAllByRole("link")
      .map((link) => link.textContent);
  expect(names()).toEqual(["Budget", "Vacances"]);
  expect(
    within(sidebar())
      .getAllByRole("link", { current: "page" })
      .map((link) => link.textContent),
  ).toEqual(["Vacances"]);
  act(() => setSpaceFilter("pro"));
  expect(names()).toEqual(["Budget"]);
  act(clearFilters);
  await projects.clear();
});

it("counts the todos of the filters, in every navigation", async () => {
  const { todos } = getLocalDb();
  await todos.bulkAdd([
    sampleTodo({ plannedOn: localToday() }),
    sampleTodo({ plannedOn: localToday(), space: "perso", priority: "P0" }),
    sampleTodo({ space: "perso" }),
    sampleTodo({ status: "waiting" }),
  ]);
  show();
  const link = (navigation: HTMLElement, name: string) =>
    within(navigation).findByRole("link", { name });
  expect(await link(sidebar(), "Aujourd’hui 2 todos")).toBeInTheDocument();
  expect(
    await link(sidebar(), "Boîte de réception 1 todo"),
  ).toBeInTheDocument();
  expect(await link(tabs(), "Boîte 1 todo")).toBeInTheDocument();

  act(() => togglePriorityFilter("P0"));
  expect(await link(tabs(), "Aujourd’hui 1 todo")).toBeInTheDocument();
  expect(await link(sidebar(), "Boîte de réception")).toBeInTheDocument();
  act(() => setSpaceFilter("pro"));
  expect(await link(tabs(), "Aujourd’hui")).toBeInTheDocument();
  act(clearFilters);

  act(() => setSpaceFilter("pro"));
  expect(await link(tabs(), "Aujourd’hui 1 todo")).toBeInTheDocument();
  expect(await link(tabs(), "Boîte")).toBeInTheDocument();
  fireEvent.click(within(tabs()).getByRole("button", { name: "Plus" }));
  expect(
    await link(screen.getByRole("dialog"), "En attente 1 todo"),
  ).toBeVisible();
  act(clearFilters);
  await todos.clear();
});
