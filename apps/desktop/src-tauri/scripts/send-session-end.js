/**
 * Runs in an open board when a page of it met the sign-in page of Access. The board then offers another
 * sign-in.
 *
 * @returns {void}
 */
export function sendSessionEnd() {
  globalThis.dispatchEvent(new CustomEvent('session-end'));
}
