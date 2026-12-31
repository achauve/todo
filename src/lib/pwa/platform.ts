import { isInstalled } from "./display";

export type InstallPlatform =
  /** Running from the home screen or as an installed application. */
  | "installed"
  /** iPhone or iPad: installation goes through the Share menu. */
  | "ios"
  /** Any other browser. */
  | "other";

export function isIos(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS presents itself as a Mac; only an iPad has a touch screen.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function getInstallPlatform(): InstallPlatform {
  if (isInstalled()) return "installed";
  return isIos() ? "ios" : "other";
}

/** Calls `onChange` when the application starts or stops running installed. */
export function subscribeToInstallPlatform(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia("(display-mode: standalone)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
