import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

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
      <AccountSection />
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
  mockRoutes({ devices: [{ body: { devices: [MAC, PHONE] } }] });
  show();
  expect(await screen.findByText(/camille@example.test/)).toBeVisible();
  const list = await screen.findByRole("list", {
    name: "Appareils connectés",
  });
  const [current, other] = within(list).getAllByRole("listitem");
  expect(current).toHaveTextContent("Safari sur Mac");
  expect(current).toHaveTextContent("cet appareil");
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
  expect(await screen.findByText(/Déconnexion faite/)).toBeVisible();
  expect(routes.sentTo("disconnect")).toEqual([{ id: PHONE.id }]);
  expect(screen.queryByText("Application sur iPhone")).toBeNull();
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

it("signs out after asking, which empties the device", async () => {
  mockRoutes({ devices: [{ body: { devices: [MAC] } }] });
  show();
  fireEvent.click(
    await screen.findByRole("button", { name: "Se déconnecter" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(await db.todos.count()).toBe(1);
  expect(screen.getByRole("button", { name: "Se déconnecter" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Se déconnecter" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Se déconnecter et effacer" }),
  );
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith("/connexion"),
  );
  expect(await db.todos.count()).toBe(0);
});

it("sends what still waits, and asks again before losing what did not leave", async () => {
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
  fireEvent.click(
    screen.getByRole("button", { name: "Se déconnecter et effacer" }),
  );
  const question = /^Une modification n’a pas pu être envoyée/;
  expect(await screen.findByRole("group", { name: question })).toBeVisible();
  expect(sent).toEqual([1]);
  expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
  expect((await readDeviceState(db)).lock).toBe("open");
  expect(await db.mutations.count()).toBe(1);

  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  const signOut = screen.getByRole("button", { name: "Se déconnecter" });
  expect(signOut).toHaveFocus();
  fireEvent.click(signOut);
  fireEvent.click(
    screen.getByRole("button", { name: "Se déconnecter et effacer" }),
  );
  // Out of use while the changes leave, but still where the keyboard is.
  const waiting = screen.getByRole("button", { name: "Se déconnecter" });
  expect(waiting).toHaveFocus();
  expect(waiting).toHaveAttribute("aria-disabled", "true");
  await screen.findByRole("group", { name: question });
  fireEvent.click(screen.getByRole("button", { name: "Effacer quand même" }));
  await waitFor(async () =>
    expect((await readDeviceState(db)).lock).toBe("signedOut"),
  );
  expect(await db.mutations.count()).toBe(0);
});
