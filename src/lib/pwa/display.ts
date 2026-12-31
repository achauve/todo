import { DISPLAY_HEADER, DISPLAY_MODES } from "@/lib/auth/protocol";

/** Whether the application runs installed, from the home screen or the Dock. */
export function isInstalled(): boolean {
  return (
    // The older signal, of Safari only.
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches)
  );
}

/** Tells our routes whether the application is installed on this device. */
export function displayHeader(): Record<string, string> {
  return {
    [DISPLAY_HEADER]: isInstalled()
      ? DISPLAY_MODES.installed
      : DISPLAY_MODES.browser,
  };
}
