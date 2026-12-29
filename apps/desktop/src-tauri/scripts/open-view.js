/**
 * Runs in an open board, for the view that a link or a notification names. A view of the same board changes the hash
 * alone. The web view asks no question before it leaves a page, so a board with a comment that nobody sent stays as it
 * is. A board that can show the view with no load of the page cancels the event `open-view`.
 *
 * @param {string} view The address of the view, on the origin of the board.
 * @returns {void}
 */
export function openView(view) {
  const { pathname, search } = new URL(view);
  const isSameBoard = pathname === location.pathname && search === location.search;

  if (
    isSameBoard ||
    (globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true })) &&
      globalThis.dispatchEvent(new CustomEvent('open-view', { cancelable: true, detail: view })))
  ) {
    location.assign(view);
  }
}
