/**
 * Runs in the page of a board before the page's own code. The board asks for the menu of the servers with the event
 * `show-server-menu`, and the app draws the menu. The page gets no answer, so it learns nothing of the other servers.
 *
 * @param {(place: { readonly x: number, readonly y: number }) => void} showMenu Reaches the app only after a press of
 *   the person. The place is in the page.
 * @returns {void}
 */
export function forwardServerMenu(showMenu) {
  globalThis.addEventListener('show-server-menu', ({ detail }) => {
    showMenu(detail);
  });
}
