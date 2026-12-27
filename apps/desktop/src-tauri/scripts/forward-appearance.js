/**
 * Runs in the page of the window before the page's own code. The settings of a board ask for another look
 * of the app with this event. The app answers with `data-app-appearance` on the root element.
 *
 * @param {(appearance: unknown) => void} setAppearance Calls the command of the app.
 * @returns {void}
 */
export function forwardAppearance(setAppearance) {
  globalThis.addEventListener('change-appearance', (event) => {
    if (event instanceof CustomEvent) {
      setAppearance(event.detail);
    }
  });
}
