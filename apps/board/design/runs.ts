import type { AgentRun } from '#src/agent-runs.ts';

import { ADA, MIRA } from './people.ts';

const RESET_AT = '2026-12-28T20:00:00.000Z';

function toRun(run: Pick<AgentRun, 'status'> & Partial<AgentRun>): AgentRun {
  return { agentName: 'Claude Code', id: run.status, owner: ADA, threadId: 1, ...run };
}

const WORKING = toRun({ status: 'working', step: 'Edits checkout-page.tsx' });
const WORKING_FOR_MIRA = toRun({ agentName: 'Codex', id: 'mira', owner: MIRA, status: 'working' });

function toFault(fault: AgentRun['fault'], more?: Partial<AgentRun>): readonly AgentRun[] {
  return [toRun({ fault, status: 'failed', ...more })];
}

export const RUNS_BY_STATE = new Map<string, readonly AgentRun[]>([
  ['busy', [toRun({ status: 'busy' })]],
  ['error', toFault('error')],
  ['interrupted', [toRun({ status: 'interrupted' })]],
  ['limit', toFault('limit', { until: RESET_AT })],
  ['no-internet', [toRun({ missing: 'internet', status: 'limited' })]],
  ['no-mcp', [toRun({ missing: 'mcpServers', status: 'limited' })]],
  ['no-branch', toFault('noBranch', { branch: 'cart-page' })],
  ['no-folder', toFault('noFolder')],
  ['not-allowed', toFault('notAllowed')],
  ['queued', [toRun({ status: 'queued' })]],
  ['signed-out', toFault('signedOut')],
  ['starting', [toRun({ status: 'starting' })]],
  ['stopped', [toRun({ status: 'stopped' })]],
  [
    'two-agents',
    [
      toRun({ status: 'working', step: 'Runs the tests' }),
      toRun({ agentName: 'Codex', status: 'queued' }),
    ],
  ],
  ['work', [WORKING, { ...WORKING_FOR_MIRA, threadId: 5 }]],
  ['working', [WORKING]],
  ['working-other', [WORKING_FOR_MIRA]],
]);
