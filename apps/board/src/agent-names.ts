import type { Agent } from '@soba/desktop/shell';

interface NamedAgent {
  readonly agent: Agent;
  readonly name: string;
}

// The coding agents that Soba knows, Udon first.
export const AGENTS: readonly NamedAgent[] = [
  { agent: 'udon', name: 'Udon' },
  { agent: 'claudeCode', name: 'Claude Code' },
  { agent: 'codex', name: 'Codex' },
];

// A later app can know one more.
export function readAgentName(agent: Agent): string {
  return AGENTS.find((known) => known.agent === agent)?.name ?? 'Your agent';
}

export function findAgent(name: string): Agent | undefined {
  return AGENTS.find((known) => known.name === name)?.agent;
}
