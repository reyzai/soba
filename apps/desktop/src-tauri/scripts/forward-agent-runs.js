/** @typedef {import('#src/shell.gen.ts').AgentRun} AgentRun */
/** @typedef {import('#src/shell.gen.ts').RunAgent} RunAgent */

/**
 * The app checks what the page sends, so a wrong shape gets the answer of a failed call.
 *
 * @template Answer
 * @typedef {(request: unknown, onAnswer: (answer: Answer) => void, onFail: () => void) => void} AskApp
 */

/**
 * Each function gives one request to the app. `claimRuns` answers with null without a press of the person, and
 * `openAccess` gives no answer, because the access is not the concern of a page.
 *
 * @typedef {object} RunCalls
 * @property {AskApp<boolean>} changeRun
 * @property {AskApp<string | null>} claimRuns
 * @property {(onAnswer: (agents: readonly RunAgent[]) => void, onFail: () => void) => void} getRunAgents
 * @property {(onAnswer: (runs: readonly AgentRun[]) => void, onFail: () => void) => void} getRuns
 * @property {(project: unknown) => void} openAccess
 * @property {AskApp<boolean>} startRuns
 */

/**
 * Runs in the page of a board before the page's own code.
 *
 * @param {RunCalls} calls
 * @returns {void}
 */
export function forwardAgentRuns({
  changeRun,
  claimRuns,
  getRunAgents,
  getRuns,
  openAccess,
  startRuns,
}) {
  globalThis.addEventListener('get-run-agents', ({ detail: takeAnswer }) => {
    getRunAgents(takeAnswer, () => {
      takeAnswer([]);
    });
  });

  globalThis.addEventListener('get-agent-runs', ({ detail: takeAnswer }) => {
    getRuns(takeAnswer, () => {
      takeAnswer([]);
    });
  });

  globalThis.addEventListener('claim-agent-runs', ({ detail: { takeAnswer, ...request } }) => {
    claimRuns(request, takeAnswer, () => {
      takeAnswer(null);
    });
  });

  globalThis.addEventListener('start-agent-runs', ({ detail: { takeAnswer, ...request } }) => {
    startRuns(request, takeAnswer, () => {
      takeAnswer(false);
    });
  });

  globalThis.addEventListener('change-agent-run', ({ detail: { takeAnswer, ...request } }) => {
    changeRun(request, takeAnswer, () => {
      takeAnswer(false);
    });
  });

  globalThis.addEventListener('open-agent-access', ({ detail: project }) => {
    openAccess(project);
  });
}
