import type { Agent } from '@soba/desktop/shell';

import type { AgentName } from '#server/mention.ts';

interface NamedAgent {
  readonly agent: Agent;
  readonly name: AgentName;
}

// The coding agents that Soba knows, Udon first.
export const AGENTS: readonly NamedAgent[] = [
  { agent: 'udon', name: 'Udon' },
  { agent: 'claudeCode', name: 'Claude Code' },
  { agent: 'codex', name: 'Codex' },
];

// A later app can know one more, which has no name here.
export function findAgentName(agent: Agent): AgentName | undefined {
  return AGENTS.find((known) => known.agent === agent)?.name;
}

export function findAgent(name: string): Agent | undefined {
  return AGENTS.find((known) => known.name === name)?.agent;
}
