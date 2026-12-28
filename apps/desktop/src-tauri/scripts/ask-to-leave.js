/**
 * Runs in an open board before the app takes it away. A board stops the event while it holds a comment or a text that
 * nobody sent, as it does before a browser closes it.
 *
 * @returns {boolean} Whether the board loses nothing.
 */
export function askToLeave() {
  return globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}
