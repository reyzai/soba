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

// The agents that the app can change. An app of an earlier version names none, and knows only these two.
export function readAgentNames(): ReadonlySet<string> {
  return new Set((document.documentElement.dataset['agents'] ?? 'claudeCode codex').split(' '));
}

// Null in an app of an earlier version, until the person let this board see the agents.
export async function readAgents(): Promise<AgentStates | null> {
  const { promise, resolve } = Promise.withResolvers<AgentStates | null>();

  globalThis.dispatchEvent(new CustomEvent(READ_EVENT, { detail: resolve }));

  return promise;
}

// Call it in the press of the person. The app sees that press, and refuses a change without one.
export async function installPlugin(agent: Agent): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  globalThis.dispatchEvent(
    new CustomEvent(INSTALL_EVENT, { detail: { agent, takeAnswer: resolve } }),
  );

  return promise;
}

// Call it in the press of the person too.
export async function removePlugin(agent: Agent): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  globalThis.dispatchEvent(
    new CustomEvent(REMOVE_EVENT, { detail: { agent, takeAnswer: resolve } }),
  );

  return promise;
}
