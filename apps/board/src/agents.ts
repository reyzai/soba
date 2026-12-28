import type { Agent, AgentStates } from '@soba/desktop/shell';

const READ_EVENT = 'get-agents';
const INSTALL_EVENT = 'install-plugin';
const REMOVE_EVENT = 'remove-plugin';

interface AgentRequest {
  readonly agent: Agent;
  readonly takeAnswer: (hasWorked: boolean) => void;
}

declare global {
  interface WindowEventMap {
    [INSTALL_EVENT]: CustomEvent<AgentRequest>;
    [READ_EVENT]: CustomEvent<(states: AgentStates | null) => void>;
    [REMOVE_EVENT]: CustomEvent<AgentRequest>;
  }
}

// The Mac app sets the attribute before the board starts. A browser and an older app have none.
export function readServerCommand(): string | undefined {
  return document.documentElement.dataset['agentServerCommand'];
}

// Null when this board may not see the agents yet.
export async function readAgents(): Promise<AgentStates | null> {
  const { promise, resolve } = Promise.withResolvers<AgentStates | null>();

  globalThis.dispatchEvent(new CustomEvent(READ_EVENT, { detail: resolve }));

  return promise;
}

// The app asks the person before it changes anything. The answer is `false` only when the agent refused the change.
export async function installPlugin(agent: Agent): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  globalThis.dispatchEvent(
    new CustomEvent(INSTALL_EVENT, { detail: { agent, takeAnswer: resolve } }),
  );

  return promise;
}

export async function removePlugin(agent: Agent): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  globalThis.dispatchEvent(
    new CustomEvent(REMOVE_EVENT, { detail: { agent, takeAnswer: resolve } }),
  );

  return promise;
}
