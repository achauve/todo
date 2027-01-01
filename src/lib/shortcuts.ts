/** Shortcuts are single keys: those of the browser come with Cmd or Ctrl. */

/** A radio or a checkbox has the focus without any text being typed. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.matches(
      'input:not([type="radio"], [type="checkbox"]), textarea, select',
    ));

/**
 * Nothing under a panel or a menu answers to the keyboard. Once closed, it
 * stays in the page for a few frames: a key pressed then is not for it.
 */
export const hasOpenPanel = (): boolean =>
  document.querySelector(
    ':is([role="dialog"], [role="menu"]):not([data-closed])',
  ) !== null;

/** Whether the key is free for a shortcut, held down or not. */
export const isFreeKey = (event: KeyboardEvent): boolean =>
  !event.metaKey &&
  !event.ctrlKey &&
  !event.altKey &&
  !event.isComposing &&
  !event.defaultPrevented &&
  !isTyping(event.target) &&
  !hasOpenPanel();

/** The key of a shortcut, in lower case; null when it is not one. */
export const shortcutKey = (event: KeyboardEvent): string | null =>
  isFreeKey(event) && !event.repeat ? event.key.toLowerCase() : null;
