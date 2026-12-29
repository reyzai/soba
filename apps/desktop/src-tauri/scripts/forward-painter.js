/**
 * Runs in the page of a board before the page's own code. The board asks for its painter with the event
 * `change-painter`, and lets it go with the same event. The app names the page of the painter, so the board does not.
 *
 * @param {(isOpen: boolean) => void} changePainter Calls the app. An open painter gives its place to a new one.
 * @returns {void}
 */
export function forwardPainter(changePainter) {
  globalThis.addEventListener('change-painter', ({ detail: isOpen }) => {
    changePainter(isOpen);
  });
}
