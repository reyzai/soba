/** @typedef {import('#src/shell.gen.ts').AgentRun} AgentRun */

/**
 * Runs in an open board after each change of a run.
 *
 * @param {readonly AgentRun[]} runs All runs of this person on this server.
 * @returns {void}
 */
export function sendAgentRuns(runs) {
  globalThis.dispatchEvent(new CustomEvent('agent-runs-change', { detail: runs }));
}
