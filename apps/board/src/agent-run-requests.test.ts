import type { AgentRun, RunThread } from '@soba/desktop/shell';

import { expect, it, onTestFinished } from 'vitest';

import { setRunAgents, setRuns, watchApp } from '#test/render/mac-app.ts';

import {
  canRunAgents,
  changeRun,
  claimRuns,
  followRuns,
  openAgentAccess,
  readRunAgents,
  readRuns,
  startRuns,
} from './agent-run-requests.ts';

const THREAD: RunThread = {
  board: 'branch:main',
  comments: [{ author: 'Ada Holm', isAgent: false, text: '@Codex make the button blue' }],
  place: 'Checkout, Card refused',
  project: { id: 'dormer', name: 'Dormer' },
  threadId: 7,
};

const RUN: AgentRun = {
  agent: 'codex',
  answer: null,
  board: 'branch:main',
  branch: null,
  fault: null,
  folder: null,
  hasChanges: false,
  id: 'run-1',
  missing: null,
  status: 'working',
  step: 'Edits button.tsx',
  threadId: 7,
  until: null,
};

it('gives a mention to the app in two steps, with the text of the press', async () => {
  const calls = watchApp();

  setRunAgents([{ agent: 'codex', isTooOld: false }], 'claim-1');

  const claim = await claimRuns(['codex'], '@Codex make the button blue');

  await expect(startRuns(claim ?? '', THREAD)).resolves.toBe(true);

  expect(calls).toStrictEqual([
    {
      command: 'claim_agent_runs',
      request: { agents: ['codex'], text: '@Codex make the button blue' },
    },
    { command: 'start_agent_runs', request: { claim: 'claim-1', thread: THREAD } },
  ]);
});

it('knows the agents and the runs of the app after a reload of the page', async () => {
  watchApp();
  setRunAgents([{ agent: 'udon', isTooOld: true }], null);
  setRuns([RUN]);

  await expect(readRunAgents()).resolves.toStrictEqual([{ agent: 'udon', isTooOld: true }]);
  await expect(readRuns()).resolves.toStrictEqual([RUN]);
});

it('follows the runs until the page stops to listen', () => {
  const listening = new AbortController();
  const lists: (readonly AgentRun[])[] = [];

  watchApp();

  onTestFinished(() => {
    listening.abort();
  });

  followRuns((runs) => {
    lists.push(runs);
  }, listening.signal);

  setRuns([RUN]);
  setRuns([]);
  listening.abort();
  setRuns([RUN]);

  expect(lists).toStrictEqual([[RUN], []]);
});

it('asks the app to change a run, and to show its own sheet', async () => {
  const calls = watchApp();

  await expect(changeRun('run-1', 'stop')).resolves.toBe(true);
  openAgentAccess(THREAD.project);

  expect(calls).toStrictEqual([
    { command: 'change_agent_run', request: { action: 'stop', runId: 'run-1' } },
    { command: 'open_agent_access', project: THREAD.project },
  ]);
});

it('has no agent in an app of an earlier version', () => {
  watchApp({ hasAgentRuns: false });

  expect(canRunAgents()).toBe(false);
});
