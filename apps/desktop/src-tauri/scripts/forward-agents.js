/** @typedef {import('#src/shell.gen.ts').AgentStates} AgentStates */

/**
 * @typedef {(agent: unknown, onAnswer: (hasWorked: boolean) => void, onFail: () => void) => void} ChangePlugin
 */

/**
 * Runs in the page of a board before the page's own code. The `detail` of each event has the function that takes
 * the answer, and a call that does not reach the app gets one too.
 *
 * @param {(onAnswer: (states: AgentStates | null) => void, onFail: () => void) => void} getAgents Null is the
 *   answer for a board that may not see the agents.
 * @param {ChangePlugin} installPlugin The answer is `false` when the agent did not take the plugin.
 * @param {ChangePlugin} removePlugin The answer is `false` when the agent kept the plugin.
 * @returns {void}
 */
export function forwardAgents(getAgents, installPlugin, removePlugin) {
  globalThis.addEventListener('get-agents', ({ detail: takeAnswer }) => {
    getAgents(takeAnswer, () => {
      takeAnswer(null);
    });
  });

  globalThis.addEventListener('install-plugin', ({ detail: { agent, takeAnswer } }) => {
    installPlugin(agent, takeAnswer, () => {
      takeAnswer(false);
    });
  });

  globalThis.addEventListener('remove-plugin', ({ detail: { agent, takeAnswer } }) => {
    removePlugin(agent, takeAnswer, () => {
      takeAnswer(false);
    });
  });
}
