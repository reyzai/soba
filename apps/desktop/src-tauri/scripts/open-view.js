/**
 * Runs in an open board, for the view that a link names. A view of the same board changes the hash alone. The web
 * view asks no question before it leaves a page, so a board with a comment that nobody sent stays as it is.
 *
 * @param {string} view The address of the view, on the origin of the board.
 * @returns {void}
 */
export function openView(view) {
  const { pathname, search } = new URL(view);
  const isSameBoard = pathname === location.pathname && search === location.search;

  if (isSameBoard || globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true }))) {
    location.assign(view);
  }
}
