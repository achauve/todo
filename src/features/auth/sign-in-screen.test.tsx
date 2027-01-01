import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_PATHS } from "@/lib/auth/protocol";
import { getLocalDb } from "@/lib/local-db/db";
import {
  applyRefusal,
  openDevice,
  readDeviceState,
  signOutDevice,
} from "@/lib/local-db/device";
import { sampleTodo } from "@/lib/model/samples";

import { SignInScreen } from "./sign-in-screen";
import { mockRoutes } from "./testing";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const EMAIL = "camille@example.test";
const db = getLocalDb();
const requested = (id = "44444444-4444-4444-8444-444444444444") => ({
  body: {
    challengeId: id,
    expiresAt: "2027-01-04T10:10:00.000Z",
    resendAfter: 60,
  },
});

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  router.replace.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function askForCode(address = EMAIL) {
  fireEvent.change(await screen.findByLabelText("Adresse e-mail"), {
    target: { value: address },
  });
  fireEvent.click(screen.getByRole("button", { name: "Recevoir mon code" }));
}

const typeCode = async (code: string) =>
  fireEvent.change(await screen.findByLabelText("Code de connexion"), {
    target: { value: code },
  });

async function refuse() {
  await openDevice(db, EMAIL);
  const state = await readDeviceState(db);
  if (state.lock === "open") {
    await applyRefusal(db, state.signInId, { wipe: false });
  }
}

describe("signing in", () => {
  it("opens the device with the code, sent as soon as it is whole", async () => {
    const routes = mockRoutes({
      request: [requested()],
      verify: [{ body: { email: EMAIL } }],
    });
    render(<SignInScreen />);
    await askForCode();
    // As it can be pasted from the email.
    await typeCode("042 917");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(routes.sentTo("request")).toEqual([{ email: EMAIL }]);
    expect(routes.sentTo("verify")).toEqual([
      { challengeId: requested().body.challengeId, code: "042917" },
    ]);
    expect(await readDeviceState(db)).toMatchObject({
      lock: "open",
      email: EMAIL,
    });
  });

  it("does not send a code that is not whole", async () => {
    const routes = mockRoutes({ request: [requested()] });
    render(<SignInScreen />);
    await askForCode();
    await typeCode("04291");
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeDisabled();
    expect(routes.sentTo("verify")).toEqual([]);
  });

  it.each([
    [
      { status: 400, body: { error: "invalid_code", attemptsLeft: 1 } },
      "Code incorrect. Il vous reste 1 essai.",
      true,
    ],
    [{ status: 410, body: { error: "expired" } }, /n'est plus valable/, true],
    [
      { status: 429, body: { error: "too_many_requests", retryAfter: 150 } },
      /Réessayez dans 3 min/,
      false,
    ],
    [{ status: 503, body: { error: "unavailable" } }, /impossible/, false],
    ["offline" as const, /impossible/, false],
  ])("says why a code did not work: %j", async (answer, text, isRefused) => {
    mockRoutes({ request: [requested()], verify: [answer] });
    render(<SignInScreen />);
    await askForCode();
    await typeCode("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    const field = screen.getByLabelText<HTMLInputElement>("Code de connexion");
    expect(field).toBeInvalid();
    // The next key replaces it.
    expect(field).toHaveFocus();
    expect(field.selectionEnd! - field.selectionStart!).toBe(6);
    // Refused, the same code is not sent again.
    const button = screen.getByRole("button", { name: "Se connecter" });
    expect(button).toHaveProperty("disabled", isRefused);
    expect((await readDeviceState(db)).lock).toBe("neverSignedIn");
  });

  it("does not send a refused code again when it is typed again", async () => {
    const refused = (attemptsLeft: number) => ({
      status: 400,
      body: { error: "invalid_code", attemptsLeft },
    });
    const { sentTo } = mockRoutes({
      request: [requested()],
      verify: [refused(2), refused(1)],
    });
    render(<SignInScreen />);
    await askForCode();
    await typeCode("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent("2 essais");
    await typeCode("12345");
    await typeCode("123456");
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeDisabled();
    await typeCode("654321");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("1 essai."),
    );
    expect(sentTo("verify")).toMatchObject([
      { code: "123456" },
      { code: "654321" },
    ]);
  });

  it.each([
    [{ status: 400, body: { error: "invalid_email" } }, /adresse e-mail/],
    [
      { status: 429, body: { error: "too_many_requests", retryAfter: 42 } },
      /Réessayez dans 42 s/,
    ],
    ["offline" as const, /Envoi impossible/],
  ])("says why no code was asked for: %j", async (answer, text) => {
    mockRoutes({ request: [answer] });
    render(<SignInScreen />);
    await askForCode();
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByLabelText("Adresse e-mail")).toHaveValue(EMAIL);
  });

  it("sends another code only after the delay, and goes back to the address", async () => {
    mockRoutes({ request: [requested()] });
    render(<SignInScreen />);
    await askForCode();
    expect(
      await screen.findByRole("button", { name: /Renvoyer un code \(dans/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Changer d'adresse" }));
    expect(screen.getByLabelText("Adresse e-mail")).toHaveValue(EMAIL);
  });

  it("leaves the code being typed when another one cannot be sent", async () => {
    const asked = requested();
    mockRoutes({
      request: [{ body: { ...asked.body, resendAfter: 0 } }, "offline"],
    });
    render(<SignInScreen />);
    await askForCode();
    await typeCode("123");
    const field = screen.getByLabelText<HTMLInputElement>("Code de connexion");
    field.setSelectionRange(3, 3);
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer un code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Envoi impossible/,
    );
    expect(field).toHaveValue("123");
    expect(field.selectionStart).toBe(3);
  });
});

describe("on a device that is not open", () => {
  it("offers the known address once the session was refused, and keeps the todos", async () => {
    await refuse();
    await db.todos.add(sampleTodo());
    mockRoutes({});
    render(<SignInScreen />);
    expect(await screen.findByLabelText("Adresse e-mail")).toHaveValue(EMAIL);
    expect(screen.getByRole("status")).toHaveTextContent("Rien n'est perdu");
    expect(await db.todos.count()).toBe(1);
  });

  it("empties it on demand, after asking", async () => {
    await refuse();
    await db.todos.add(sampleTodo());
    mockRoutes({ signOut: [{}] });
    render(<SignInScreen />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Effacer cet appareil" }),
    );
    expect(await db.todos.count()).toBe(1);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Effacer" }));
    expect(await screen.findByText(/Vous êtes déconnecté/)).toBeVisible();
    expect(await db.todos.count()).toBe(0);
  });

  it("tells the server that the session is over, again when the network is back", async () => {
    await openDevice(db, EMAIL);
    await signOutDevice(db);
    const routes = mockRoutes({ signOut: ["offline", {}] });
    render(<SignInScreen />);
    await waitFor(() => expect(routes.sentTo("signOut")).toHaveLength(1));
    expect(await readDeviceState(db)).toMatchObject({
      revocationPending: true,
    });

    window.dispatchEvent(new Event("online"));
    await waitFor(async () =>
      expect(await readDeviceState(db)).toMatchObject({
        revocationPending: false,
      }),
    );
  });

  it("asks again by itself once the server refused, less and less often", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await openDevice(db, EMAIL);
    await signOutDevice(db);
    const refused = { status: 503, body: { error: "unavailable" } };
    const routes = mockRoutes({ signOut: [refused, refused, refused, {}] });
    render(<SignInScreen />);
    const asked = (count: number) =>
      vi.waitFor(async () => {
        expect(routes.sentTo("signOut")).toHaveLength(count);
        // The failure is known, and the next one is planned.
        expect(vi.getTimerCount()).toBe(1);
      });
    await asked(1);
    for (const [count, delay] of [
      [1, 2_000],
      [2, 4_000],
    ] as const) {
      vi.advanceTimersByTime(delay - 1);
      expect(routes.sentTo("signOut")).toHaveLength(count);
      vi.advanceTimersByTime(1);
      await asked(count + 1);
    }
    vi.advanceTimersByTime(8_000);
    await vi.waitFor(async () =>
      expect(await readDeviceState(db)).toMatchObject({
        revocationPending: false,
      }),
    );
    // Confirmed: nothing is planned, and nothing makes it ask again.
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0));
    window.dispatchEvent(new Event("online"));
    vi.advanceTimersByTime(600_000);
    await new Promise((resolve) => setImmediate(resolve));
    expect(routes.sentTo("signOut")).toHaveLength(4);
  });

  it("asks again at once when the page is back, never twice at a time", async () => {
    await openDevice(db, EMAIL);
    await signOutDevice(db);
    const routes = mockRoutes({ signOut: ["offline", {}] });
    render(<SignInScreen />);
    await waitFor(() => expect(routes.sentTo("signOut")).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
    await waitFor(async () =>
      expect(await readDeviceState(db)).toMatchObject({
        revocationPending: false,
      }),
    );
    expect(routes.sentTo("signOut")).toHaveLength(2);
  });

  it("does not end the session a code is about to open", async () => {
    await openDevice(db, EMAIL);
    await signOutDevice(db);
    const routes = mockRoutes({
      signOut: ["offline"],
      request: [requested()],
    });
    render(<SignInScreen />);
    await askForCode();
    await screen.findByLabelText("Code de connexion");
    const before = routes.sentTo("signOut").length;
    window.dispatchEvent(new Event("online"));
    expect(routes.sentTo("signOut")).toHaveLength(before);
  });

  it("gives up a sign-out still on its way once a code is asked for", async () => {
    await openDevice(db, EMAIL);
    await signOutDevice(db);
    mockRoutes({ request: [requested()] });
    const routes = globalThis.fetch;
    let signal: AbortSignal | null | undefined;
    vi.stubGlobal("fetch", (path: string, init: RequestInit) => {
      if (path !== AUTH_PATHS.signOut) return routes(path, init);
      signal = init.signal;
      return new Promise(() => {});
    });
    render(<SignInScreen />);
    await waitFor(() => expect(signal?.aborted).toBe(false));
    await askForCode();
    await screen.findByLabelText("Code de connexion");
    expect(signal?.aborted).toBe(true);
  });
});

it("does not go back to the address while the code is checked", async () => {
  mockRoutes({ request: [requested()] });
  const routes = globalThis.fetch;
  vi.stubGlobal("fetch", (path: string, init: RequestInit) =>
    path === AUTH_PATHS.verify ? new Promise(() => {}) : routes(path, init),
  );
  render(<SignInScreen />);
  await askForCode();
  await typeCode("042917");
  expect(
    screen.getByRole("button", { name: "Changer d'adresse" }),
  ).toBeDisabled();
});

it("says so when the device cannot keep the sign-in", async () => {
  mockRoutes({
    request: [requested()],
    verify: [{ body: { email: EMAIL } }],
  });
  render(<SignInScreen />);
  await askForCode();
  await screen.findByLabelText("Code de connexion");
  vi.spyOn(db.meta, "put").mockRejectedValueOnce(new Error("quota"));
  await typeCode("042917");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "n'a pas pu enregistrer la connexion",
  );
  expect(
    screen.getByRole("button", { name: "Changer d'adresse" }),
  ).toBeEnabled();
});

it("leaves for the application when another tab signs in", async () => {
  mockRoutes({});
  render(<SignInScreen />);
  await screen.findByLabelText("Adresse e-mail");
  await openDevice(db, EMAIL);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
});
