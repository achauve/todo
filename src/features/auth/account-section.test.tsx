import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { UndoProvider } from "@/components/undo";
import type { Device } from "@/lib/auth/protocol";
import { getLocalDb } from "@/lib/local-db/db";
import { openDevice, readDeviceState } from "@/lib/local-db/device";
import { createTodo } from "@/lib/local-db/gestures";
import { sampleTodo } from "@/lib/model/samples";
import { SYNC_PATHS } from "@/lib/sync/protocol";

import { AccountSection } from "./account-section";
import { SignInGate } from "./sign-in-gate";
import { mockRoutes } from "./testing";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const db = getLocalDb();
const device = (changes: Partial<Device>): Device => ({
  id: crypto.randomUUID(),
  isCurrent: false,
  browser: "safari",
  system: "iphone",
  isInstalled: true,
  connectedAt: "2027-01-04T10:00:00.000Z",
  lastSeenAt: "2027-01-05T10:00:00.000Z",
  ...changes,
});
const MAC = device({ isCurrent: true, system: "mac", isInstalled: false });
const PHONE = device({});

const show = () =>
  render(
    <SignInGate>
      <UndoProvider>
        <AccountSection />
      </UndoProvider>
    </SignInGate>,
  );

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  await openDevice(db, "camille@example.test");
  await db.todos.add(sampleTodo());
  router.replace.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

it("shows the address and the connected devices", async () => {
  const night = new Date();
  night.setDate(night.getDate() - 1);
  night.setHours(0, 5, 0, 0);
  const phone = { ...PHONE, lastSeenAt: night.toISOString() };
  mockRoutes({ devices: [{ body: { devices: [MAC, phone] } }] });
  show();
  expect(await screen.findByText(/camille@example.test/)).toBeVisible();
  const list = await screen.findByRole("list", {
    name: "Appareils connectés",
  });
  expect(within(list).getByText(/^Utilisé hier à 0:05/)).toBeVisible();
  const [current, other] = within(list).getAllByRole("listitem");
  expect(current).toHaveTextContent("Safari sur Mac");
  expect(current).toHaveTextContent("Cet appareil. Connecté le");
  expect(within(current!).queryByRole("button")).toBeNull();
  expect(other).toHaveTextContent("Application sur iPhone");
});

it("disconnects another device after asking, then reads the list again", async () => {
  const routes = mockRoutes({
    devices: [
      { body: { devices: [MAC, PHONE] } },
      { body: { devices: [MAC] } },
    ],
    disconnect: [{ body: { disconnected: [PHONE.id] } }],
  });
  show();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Déconnecter Application sur iPhone",
    }),
  );
  expect(routes.sentTo("disconnect")).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Déconnecter" }));
  expect(
    await screen.findByText("Application sur iPhone est déconnecté"),
  ).toBeVisible();
  expect(routes.sentTo("disconnect")).toEqual([{ id: PHONE.id }]);
  expect(await screen.findByText(/^Aucun autre appareil/)).toBeVisible();
  expect(screen.queryByText("Application sur iPhone")).toBeNull();
  // It cannot be undone.
  expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
});

it("disconnects all the others at once", async () => {
  const routes = mockRoutes({
    devices: [{ body: { devices: [MAC, PHONE, device({})] } }],
    disconnect: [{ body: { disconnected: [PHONE.id] } }],
  });
  show();
  fireEvent.click(
    await screen.findByRole("button", { name: /tous les autres/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Tout déconnecter" }));
  await waitFor(() =>
    expect(routes.sentTo("disconnect")).toEqual([{ others: true }]),
  );
});

it("says that the list needs the network, and tries again", async () => {
  mockRoutes({ devices: ["offline", { body: { devices: [MAC] } }] });
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent("indisponible");
  expect((await readDeviceState(db)).lock).toBe("open");
  fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
  expect(await screen.findByText("Safari sur Mac")).toBeVisible();
});

it.each([
  [{ error: "unauthenticated" }, "sessionRefused", 1],
  [{ error: "unauthenticated", wipe: true }, "signedOut", 0],
])("closes on a refusal of the server: %j", async (body, lock, todos) => {
  mockRoutes({ devices: [{ status: 401, body }] });
  show();
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith("/connexion"),
  );
  expect((await readDeviceState(db)).lock).toBe(lock);
  expect(await db.todos.count()).toBe(todos);
  expect(screen.queryByRole("heading", { name: "Compte" })).toBeNull();
});

const dialog = async (name: string) =>
  within(await screen.findByRole("dialog", { name }));

it("signs out after asking, which empties the device", async () => {
  mockRoutes({ devices: [{ body: { devices: [MAC] } }] });
  show();
  const signOut = await screen.findByRole("button", { name: "Se déconnecter" });
  fireEvent.click(signOut);
  let question = await dialog("Se déconnecter ?");
  fireEvent.click(question.getByRole("button", { name: "Annuler" }));
  expect(await db.todos.count()).toBe(1);
  await waitFor(() => expect(signOut).toHaveFocus());
  fireEvent.click(signOut);
  question = await dialog("Se déconnecter ?");
  fireEvent.click(question.getByRole("button", { name: "Se déconnecter" }));
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith("/connexion"),
  );
  expect(await db.todos.count()).toBe(0);
});

it("sends what still waits, and says what would be lost when it cannot", async () => {
  mockRoutes({ devices: [{ body: { devices: [MAC] } }] });
  await createTodo(db, { title: "Un", place: { space: "pro" } });
  const routes = globalThis.fetch;
  const sent: number[] = [];
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    if (path === SYNC_PATHS.push) sent.push(await db.mutations.count());
    return routes(path, init);
  });
  show();
  fireEvent.click(
    await screen.findByRole("button", { name: "Se déconnecter" }),
  );
  let question = await dialog("Se déconnecter et perdre 1 modification ?");
  expect(sent).toEqual([1]);
  expect((await readDeviceState(db)).lock).toBe("open");

  // Another tab writes while the question is asked: it is asked again.
  await createTodo(db, { title: "Deux", place: { space: "pro" } });
  fireEvent.click(question.getByRole("button", { name: "Se déconnecter" }));
  question = await dialog("Se déconnecter et perdre 2 modifications ?");
  expect(await db.mutations.count()).toBe(2);
  fireEvent.click(question.getByRole("button", { name: "Se déconnecter" }));
  await waitFor(async () =>
    expect((await readDeviceState(db)).lock).toBe("signedOut"),
  );
  expect(await db.mutations.count()).toBe(0);
});
