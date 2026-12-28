import type { AgentRun } from '@soba/desktop/shell';

import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';

import type { Author, Comment, Thread } from '#server/thread.ts';

import { REPLY_DRAFT } from '#server/thread.ts';
import {
  ALICE,
  BOARD,
  BOB,
  listSentRuns,
  sendToBoard,
  server,
  setPeople,
  THREADS_PATH,
} from '#test/render/board-server.ts';
import {
  findNewCommentField,
  openCommentList,
  openThread,
  pressPage,
  user,
} from '#test/render/commands.ts';
import { setRunAgents, setRuns, watchApp } from '#test/render/mac-app.ts';
import { loadPages, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { TEAMMATE } from '#test/render/teammate.ts';
import { toComment, toThread } from '#test/render/threads.ts';

const THREAD_ID = 71;
const REPLIES_PATH = `${THREADS_PATH}/:id/comments`;
const CLAIM = 'claim-1';
const LONGEST_NAME = 100;
const LONG_NAME = 300;
const MENTION_TEXT = '@Claude Code make it red';

const AGENTS = [
  { agent: 'udon', isTooOld: true },
  { agent: 'claudeCode', isTooOld: false },
] as const;

const ANSWER_OF_AGENT: Author = { ...ALICE, agentName: 'Claude Code', isAgent: true };

function toRun(run: Partial<AgentRun>): AgentRun {
  return {
    agent: 'claudeCode',
    answer: null,
    board: BOARD,
    branch: null,
    fault: null,
    folder: null,
    hasChanges: false,
    id: 'run-1',
    missing: null,
    status: 'working',
    step: null,
    threadId: THREAD_ID,
    until: null,
    ...run,
  };
}

function toRepliedThread(...replies: readonly Comment[]): Thread {
  return toThread({ comments: [toComment({ id: THREAD_ID }), ...replies], id: THREAD_ID });
}

// The server keeps the reply as it came.
function takeReply(...laterComments: readonly Comment[]): void {
  server.use(
    http.post(REPLIES_PATH, async ({ request }) => {
      const { text } = REPLY_DRAFT.parse(await request.json());

      const thread = toRepliedThread(toComment({ author: ALICE, id: 72, text }), ...laterComments);

      return HttpResponse.json({ thread }, { status: 201 });
    }),
  );
}

async function writeMention(field: HTMLElement): Promise<void> {
  await user.type(field, '@cla');
  await screen.findByRole('option', { name: 'Claude Code' });
  await user.keyboard('{Enter}make it red{Enter}');
}

async function openThreadInApp(thread = toRepliedThread()): Promise<HTMLElement> {
  await openBoard([thread]);

  return openThread('Wrong colour');
}

describe('A mention of an agent', () => {
  it('starts it with the thread, which ends with the comment of the person', async () => {
    const calls = watchApp();

    setRunAgents(AGENTS, CLAIM);
    takeReply(toComment({ id: 73, text: 'And delete the rest' }));
    await writeMention(await openThreadInApp());

    await waitFor(() => {
      expect(calls.map(({ command }) => command)).toContain('start_agent_runs');
    });

    expect(calls).toContainEqual({
      command: 'claim_agent_runs',
      request: { agents: ['claudeCode'], text: MENTION_TEXT },
    });

    expect(calls).toContainEqual({
      command: 'start_agent_runs',
      request: {
        claim: CLAIM,
        thread: {
          board: BOARD,
          comments: [
            { author: BOB.name, isAgent: false, text: 'Wrong colour' },
            { author: ALICE.name, isAgent: false, text: MENTION_TEXT },
          ],
          place: 'Page: Settings / Members\nState: Full',
          project: { id: null, name: 'Shop design' },
          threadId: THREAD_ID,
        },
      },
    });
  });

  it('starts nothing when the server does not take the comment', async () => {
    const calls = watchApp();

    setRunAgents(AGENTS, CLAIM);
    server.use(http.post(REPLIES_PATH, () => HttpResponse.error()));
    await writeMention(await openThreadInApp());
    await screen.findByText(/^No answer from the server/u);

    expect(calls.map(({ command }) => command)).not.toContain('start_agent_runs');
  });

  it('says so when the app refuses the start', async () => {
    watchApp();
    setRunAgents(AGENTS, null);
    takeReply();
    await writeMention(await openThreadInApp());

    // The room tells each page of the new comment.
    await sendToBoard({
      thread: toRepliedThread(toComment({ author: ALICE, id: 72, text: MENTION_TEXT })),
      type: 'thread',
    });

    expect(await screen.findByText('Your agent did not start')).toBeTruthy();
  });

  it('leads to the settings from an agent that is too old', async () => {
    watchApp();
    setRunAgents(AGENTS, CLAIM);
    await user.type(await openThreadInApp(), '@udon');

    const row = await screen.findByRole('option', { name: /Update Udon first/u });

    await user.click(row);

    expect(await screen.findByRole('tabpanel', { name: 'Agents' })).toBeTruthy();
  });

  it('needs an app that can start agents', async () => {
    watchApp({ hasAgentRuns: false });
    setPeople([]);
    await user.type(await openThreadInApp(), '@claude');

    expect(await screen.findByText('This version of Soba starts no agents.')).toBeTruthy();
  });

  it('works on the board of a computer, where only the agents are in the list', async () => {
    watchApp();
    setRunAgents(AGENTS, CLAIM);
    renderBoard({ boards: [] });
    await loadPages();
    await user.keyboard('c');
    await pressPage('Full');
    await user.type(await findNewCommentField(), '@');

    expect(await screen.findByRole('option', { name: 'Claude Code' })).toBeTruthy();
    expect(screen.queryByText('People')).toBeNull();
  });
});

describe('A run of the person at the board', () => {
  it('shows its step and stops with one press, and the team sees only that it works', async () => {
    const calls = watchApp();

    await openThreadInApp();
    setRuns([toRun({ step: 'Edits page.tsx' }), toRun({ board: 'branch:other', id: 'run-2' })]);

    expect(await screen.findAllByText('Claude Code works on this')).toHaveLength(1);
    expect(screen.getByText('Edits page.tsx')).toBeTruthy();

    await waitFor(() => {
      expect(listSentRuns()).toStrictEqual([
        { agentName: 'Claude Code', status: 'works', threadId: THREAD_ID },
      ]);
    });

    await user.click(screen.getByRole('button', { name: 'Stop' }));

    expect(calls).toContainEqual({
      command: 'change_agent_run',
      request: { action: 'stop', runId: 'run-1' },
    });

    setRuns([]);

    await waitFor(() => {
      expect(listSentRuns()).toStrictEqual([]);
    });

    expect(screen.queryByText('Claude Code works on this')).toBeNull();
  });

  it('shows at once on a board that opens during the work', async () => {
    watchApp();
    setRuns([toRun({ status: 'queued' })]);
    await openThreadInApp();

    expect(await screen.findByText('Claude Code is next')).toBeTruthy();
  });

  it.each([
    {
      button: 'Try Again',
      // The words between the day and the time depend on the browser.
      detail: /^It can go on after Dec 31\D+23:05\.$/u,
      // The limit of a week ends on another day.
      run: { fault: 'limit', status: 'failed', until: '2026-12-31T23:05:00' },
      title: 'Claude Code reached its limit',
    },
    {
      button: 'Try Again',
      detail: 'No folder on this Mac has the branch “cart-page”.',
      run: { branch: 'cart-page', fault: 'noBranch', status: 'failed' },
      title: 'Claude Code did not start',
    },
    {
      button: 'Choose Folder…',
      detail: 'Soba does not know where the code is.',
      run: { fault: 'noFolder', status: 'failed' },
      title: 'Claude Code did not start',
    },
    {
      button: 'OK',
      detail: 'A branch of this repository changed during its work.',
      run: { status: 'branchMoved' },
      title: 'Claude Code is done',
    },
    {
      button: 'OK',
      detail:
        'Look at this folder before you open the project in an editor. The agent left a Git repository there: “packages/new”',
      run: { folder: 'packages/new', status: 'nestedRepository' },
      title: 'Claude Code needs a look',
    },
    {
      button: 'Continue',
      detail: 'The changes so far are in your folder.',
      run: { hasChanges: true, status: 'stopped' },
      title: 'Claude Code was stopped',
    },
    {
      button: 'Continue',
      detail: 'Soba closed during the work. The changes so far are in your folder.',
      run: { hasChanges: true, status: 'interrupted' },
      title: 'Claude Code did not finish',
    },
    {
      button: 'Continue',
      detail: 'Soba closed during the work.',
      run: { status: 'interrupted' },
      title: 'Claude Code did not finish',
    },
  ] as const)('says "$detail" with one next step', async ({ button, detail, run, title }) => {
    watchApp();
    await openThreadInApp();
    setRuns([toRun(run)]);

    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByText(detail)).toBeTruthy();
    expect(screen.getByRole('button', { name: button })).toBeTruthy();
  });

  it('says nothing of changes when the agent made none before the stop', async () => {
    watchApp();
    await openThreadInApp();
    setRuns([toRun({ status: 'stopped' })]);
    await screen.findByText('Claude Code was stopped');

    expect(screen.queryByText(/changes/u)).toBeNull();
  });

  // Without a way out, a mention by mistake holds the folder, and its mark stays at the pin.
  it.each([
    { label: 'Cancel', next: 'Start Now', run: { status: 'busy' } },
    { label: 'Dismiss', next: 'Try Again', run: { fault: 'error', status: 'failed' } },
    { label: 'Dismiss', next: 'Change…', run: { missing: 'internet', status: 'limited' } },
    { label: 'Dismiss', next: 'Continue', run: { status: 'interrupted' } },
    { label: 'Dismiss', next: 'Continue', run: { status: 'stopped' } },
  ] as const)('goes away with "$label" beside "$next"', async ({ label, next, run }) => {
    const calls = watchApp();

    await openThreadInApp();
    setRuns([toRun(run)]);

    expect(await screen.findByRole('button', { name: next })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: label }));

    expect(calls).toContainEqual({
      command: 'change_agent_run',
      request: { action: 'stop', runId: 'run-1' },
    });
  });

  it('gives the person the answer that the server refused', async () => {
    const calls = watchApp();

    await openThreadInApp();
    setRuns([toRun({ answer: 'It is red now.', fault: 'answerRefused', status: 'failed' })]);
    await screen.findByText('Claude Code could not answer');
    await user.click(screen.getByRole('button', { name: 'Copy Answer' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    await expect(navigator.clipboard.readText()).resolves.toBe('It is red now.');

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(calls).toContainEqual({
      command: 'change_agent_run',
      request: { action: 'stop', runId: 'run-1' },
    });
  });

  // The agent can choose a name that hides or turns the words around it.
  it.each([
    {
      detail:
        'Look at this folder before you open the project in an editor. The agent left a Git repository there: “lib"new safe”',
      run: { folder: 'lib”\u202Enew\u200B\n\n safe\u2069', status: 'nestedRepository' },
    },
    {
      detail: `Look at this folder before you open the project in an editor. The agent left a Git repository there: “${'x'.repeat(LONGEST_NAME)}…”`,
      run: { folder: 'x'.repeat(LONG_NAME), status: 'nestedRepository' },
    },
    {
      detail: 'Edits page.tsx',
      run: { status: 'working', step: 'Edits \u202Epage.tsx\u0007\n' },
    },
    {
      detail: `Edits ${'x'.repeat(LONGEST_NAME - 'Edits '.length)}…`,
      run: { status: 'working', step: `Edits ${'x'.repeat(LONG_NAME)}` },
    },
    {
      detail: 'No folder on this Mac has the branch “cart"page”.',
      run: { branch: 'cart”\u2066page', fault: 'noBranch', status: 'failed' },
    },
  ] as const)('cleans the names in a text of a run, as in "$detail"', async ({ detail, run }) => {
    watchApp();
    await openThreadInApp();
    setRuns([toRun(run)]);

    const note = await screen.findByText(detail);

    // The search ignores the space at the ends.
    expect(note.textContent).toBe(detail);
  });

  it('opens the switches of the app when it had no internet', async () => {
    const calls = watchApp();

    await openThreadInApp();
    setRuns([toRun({ missing: 'internet', status: 'limited' })]);
    await screen.findByText('Claude Code had no internet');
    await user.click(screen.getByRole('button', { name: 'Change…' }));

    expect(calls.map(({ command }) => command)).toContain('open_agent_access');
  });

  it('marks its pin and its row after a failure', async () => {
    watchApp();
    await openBoard([toRepliedThread()]);
    setRuns([toRun({ fault: 'error', status: 'failed' })]);

    expect(
      await screen.findByRole('button', { name: /^Comment by.*Claude Code did not finish$/u }),
    ).toBeTruthy();

    const list = within(await openCommentList());

    expect(list.getByText('Claude Code did not finish')).toBeTruthy();
  });
});

it('shows the work of an agent of a teammate, as long as they are on the board', async () => {
  await openThreadInApp();

  await sendToBoard({ participant: { ...TEAMMATE, place: null }, type: 'joined' });

  await sendToBoard({
    id: TEAMMATE.id,
    runs: [{ agentName: 'Codex', status: 'works', threadId: THREAD_ID }],
    type: 'agent-runs',
  });

  expect(await screen.findByText('Codex works on this for Bob Brown')).toBeTruthy();

  await sendToBoard({ id: TEAMMATE.id, type: 'left' });

  expect(screen.queryByText('Codex works on this for Bob Brown')).toBeNull();
});

describe('The reply after an answer of my agent', () => {
  const question = toComment({ author: ANSWER_OF_AGENT, id: 74, text: 'Red or blue?' });
  const answer = toComment({ author: ANSWER_OF_AGENT, id: 75, text: 'Done.' });

  it('starts with its name when it asked something', async () => {
    watchApp();

    const field = await openThreadInApp(toRepliedThread(question));

    expect(field.textContent).toBe('@Claude Code ');
    expect(screen.getByText('Claude Code waits for your reply')).toBeTruthy();
    expect(screen.getByText(/for Alice Adams/u)).toBeTruthy();
  });

  it('says how to go on after another answer', async () => {
    watchApp();

    const field = await openThreadInApp(toRepliedThread(answer));

    expect(field.textContent).toBe('');
    expect(field.getAttribute('aria-placeholder')).toBe('Type @Claude Code to go on with it');
  });

  it('stays empty in a browser, which starts no agent', async () => {
    const field = await openThreadInApp(toRepliedThread(question));

    expect(field.textContent).toBe('');
    expect(screen.getByText('Claude Code waits for a reply from Alice Adams')).toBeTruthy();
  });
});
