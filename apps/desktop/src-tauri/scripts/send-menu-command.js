/**
 * Runs in an open board after a press on one of its items in the menu bar.
 *
 * @param {{ readonly command: string, readonly size?: string }} detail The command `size` has the name of a size.
 * @returns {void}
 */
export function sendMenuCommand(detail) {
  globalThis.dispatchEvent(new CustomEvent('menu-command', { detail }));
}
