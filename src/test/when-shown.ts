import { onTestFinished } from "vitest";

/**
 * Runs `press` as soon as `selector` is in the page: after React has drawn it,
 * before its `useEffect`s. A key pressed then must not be lost.
 */
export function whenShown(
  selector: string,
  press: (element: HTMLElement) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(() => {
      const element = document.querySelector<HTMLElement>(selector);
      if (element === null) return;
      observer.disconnect();
      try {
        press(element);
        resolve();
      } catch (error) {
        reject(error as Error);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

/** Without `act`, which would run the effects first. */
export const pressNow = (key: string): boolean =>
  document.activeElement!.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );

/**
 * A panel or a menu that closes stays in the page for a few frames, more on a
 * slow device: here, until the end of the test, even when it fails.
 */
export function keepClosedPanels(): void {
  const before = Element.prototype.getAnimations;
  Element.prototype.getAnimations = () => [
    { playState: "running", finished: new Promise(() => {}) } as never,
  ];
  onTestFinished(() => {
    Element.prototype.getAnimations = before;
  });
}
