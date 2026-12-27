/** @typedef {import('#src/shell.gen.ts').OpenError} OpenError */

/**
 * @template Answer
 * @typedef {(onAnswer: (answer: Answer) => void, onFail: () => void) => void} CallApp
 */

/**
 * Runs in the page of the window before the page's own code. A board asks for another sign-in with the
 * event `renew-session`, and ends the session with `sign-out`. The `detail` of each event is the function
 * that takes the answer. A call that does not reach the app is a failure too, so each event gets an answer.
 *
 * @param {CallApp<OpenError | null>} renewSession The answer is null once the new session holds.
 * @param {CallApp<boolean>} signOut The answer is `false` when the session goes on.
 * @returns {void}
 */
export function forwardSession(renewSession, signOut) {
  globalThis.addEventListener('renew-session', ({ detail: takeAnswer }) => {
    renewSession(takeAnswer, () => {
      takeAnswer({ kind: 'signInFailed' });
    });
  });

  globalThis.addEventListener('sign-out', ({ detail: takeAnswer }) => {
    signOut(takeAnswer, () => {
      takeAnswer(false);
    });
  });
}
