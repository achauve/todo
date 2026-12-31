"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { requestPersistentStorage } from "@/lib/pwa/persistent-storage";
import {
  getInstallPlatform,
  subscribeToInstallPlatform,
} from "@/lib/pwa/platform";
import {
  startServiceWorker,
  unregisterServiceWorkers,
  type ServiceWorkerHandle,
} from "@/lib/pwa/service-worker";

/**
 * How the application can be installed from here:
 * - `ios`: by hand, through the Share menu;
 * - `prompt`: the browser has its own dialog for it;
 * - `none`: already installed, or the browser says nothing about it.
 */
export type InstallMode = "ios" | "prompt" | "none";

export interface Pwa {
  /** A new version is installed, and waits to replace this one. */
  isUpdateReady: boolean;
  /** The new version was asked for: the page is about to load again. */
  isUpdating: boolean;
  /** It was asked for, and could not be fetched. */
  hasUpdateFailed: boolean;
  /** Goes to the new version, fetched first if needed. */
  applyUpdate: () => void;
  /** Looks for a new version now. */
  checkForUpdate: () => void;
  installMode: InstallMode;
  /** Opens the dialog of the browser (`prompt` only). */
  promptInstall: () => void;
}

export const PwaContext = createContext<Pwa>({
  isUpdateReady: false,
  isUpdating: false,
  hasUpdateFailed: false,
  applyUpdate: () => {},
  checkForUpdate: () => {},
  installMode: "none",
  promptInstall: () => {},
});

export const usePwa = (): Pwa => useContext(PwaContext);

/** Chromium only: lets a page open the installation dialog. */
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<unknown> };

/**
 * What makes the application installable and usable offline: the service
 * worker, its new versions, and the storage the browser is asked to keep.
 */
export function PwaProvider({
  serviceWorker,
  children,
}: {
  /** Without it, one left by a production build on this origin is removed. */
  serviceWorker: boolean;
  children: ReactNode;
}) {
  const [isUpdateReady, setIsUpdateReady] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [hasUpdateFailed, setHasUpdateFailed] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const handle = useRef<ServiceWorkerHandle | null>(null);

  // Unknown in the prerender, hence "installed": nothing is offered until the
  // browser has been looked at.
  const platform = useSyncExternalStore(
    subscribeToInstallPlatform,
    getInstallPlatform,
    () => "installed" as const,
  );

  useEffect(() => {
    if (!serviceWorker) {
      void unregisterServiceWorkers();
      return;
    }
    const started = startServiceWorker({
      onUpdateReady: () => setIsUpdateReady(true),
    });
    handle.current = started;
    return () => {
      started.dispose();
      handle.current = null;
    };
  }, [serviceWorker]);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      // Kept: the dialog opens from our own button.
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (handle.current === null) return;
    setIsUpdating(true);
    setHasUpdateFailed(false);
    void handle.current.applyUpdate().then((isApplied) => {
      if (isApplied) return;
      setIsUpdating(false);
      setHasUpdateFailed(true);
    });
  }, []);

  const checkForUpdate = useCallback(
    () => handle.current?.checkForUpdate(),
    [],
  );

  const promptInstall = useCallback(() => {
    // The event serves once, whatever the answer.
    void installPrompt?.prompt();
    setInstallPrompt(null);
  }, [installPrompt]);

  const installMode: InstallMode =
    platform === "ios"
      ? "ios"
      : platform === "other" && installPrompt !== null
        ? "prompt"
        : "none";

  const value = useMemo(
    () => ({
      isUpdateReady,
      isUpdating,
      hasUpdateFailed,
      applyUpdate,
      checkForUpdate,
      installMode,
      promptInstall,
    }),
    [
      isUpdateReady,
      isUpdating,
      hasUpdateFailed,
      applyUpdate,
      checkForUpdate,
      installMode,
      promptInstall,
    ],
  );
  return <PwaContext value={value}>{children}</PwaContext>;
}
