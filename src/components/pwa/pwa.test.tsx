import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { requestPersistentStorage } from "@/lib/pwa/persistent-storage";
import { startServiceWorker } from "@/lib/pwa/service-worker";
import { IPHONE_USER_AGENT, restoreBrowser, stubBrowser } from "@/test/browser";

import { InstallSection } from "./install-section";
import { PwaProvider } from "./pwa-provider";
import { UpdateNotice } from "./update-notice";

vi.mock("@/lib/pwa/persistent-storage", () => ({
  requestPersistentStorage: vi.fn(async () => true),
}));
vi.mock("@/lib/pwa/service-worker", async (original) => ({
  ...(await original<typeof import("@/lib/pwa/service-worker")>()),
  startServiceWorker: vi.fn(),
}));

const show = (serviceWorker = false) =>
  render(
    <PwaProvider serviceWorker={serviceWorker}>
      <UpdateNotice />
      <InstallSection />
    </PwaProvider>,
  );
const installation = () =>
  screen.queryByRole("region", { name: "Installer l’application" });
const IPHONE = { userAgent: IPHONE_USER_AGENT, platform: "iPhone" };

beforeEach(() => vi.clearAllMocks());
afterEach(restoreBrowser);

it("spells out the installation on an iPhone, until it is done", () => {
  stubBrowser(IPHONE);
  const { unmount } = show();
  const steps = within(installation()!).getAllByRole("listitem");
  expect(steps).toHaveLength(3);
  expect(steps[1]).toHaveTextContent("Choisissez Sur l’écran d’accueil");
  unmount();
  stubBrowser({ ...IPHONE, standalone: true });
  show();
  expect(installation()).toBeNull();
});

it("elsewhere, offers the installation once, when the browser can do it", () => {
  stubBrowser();
  show();
  expect(installation()).toBeNull();
  const prompt = vi.fn(async () => {});
  const event = Object.assign(
    new Event("beforeinstallprompt", { cancelable: true }),
    { prompt },
  );
  act(() => void window.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Installer" }));
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(installation()).toBeNull();
});

it("asks the browser to keep the data of the device", () => {
  show();
  expect(requestPersistentStorage).toHaveBeenCalledTimes(1);
});

it("goes to the new version on demand, and can be asked again", async () => {
  let answer: (isApplied: boolean) => void = () => {};
  const handle = {
    applyUpdate: vi.fn(
      () => new Promise<boolean>((resolve) => (answer = resolve)),
    ),
    checkForUpdate: vi.fn(),
    dispose: vi.fn(),
  };
  vi.mocked(startServiceWorker).mockReturnValue(handle);
  const { unmount } = show(true);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  act(() => vi.mocked(startServiceWorker).mock.calls[0]![0].onUpdateReady());
  expect(screen.getByRole("status")).toHaveTextContent(
    "Nouvelle version disponible.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Mettre à jour" }));
  expect(screen.getByRole("button", { name: "Mise à jour…" })).toBeDisabled();
  // Without network, there was nothing to fetch.
  await act(async () => answer(false));
  expect(screen.getByRole("button", { name: "Mettre à jour" })).toBeEnabled();
  expect(screen.getByRole("status")).toHaveTextContent("Réessayez");
  unmount();
  expect(handle.dispose).toHaveBeenCalledTimes(1);
});
