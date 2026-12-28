/**
 * Runs in the page of the window before the page's own code. A board asks for the restart into the update that is
 * ready with the event `restart-to-update`. Its `detail` is the function that takes the answer, also when the call
 * does not reach the app.
 *
 * @param {(onAnswer: (isRestarting: boolean) => void, onFail: () => void) => void} restart Calls the app. The
 * answer is `false` when the app goes on.
 * @returns {void}
 */
export function forwardRestart(restart) {
  globalThis.addEventListener('restart-to-update', ({ detail: takeAnswer }) => {
    restart(takeAnswer, () => {
      takeAnswer(false);
    });
  });
}
