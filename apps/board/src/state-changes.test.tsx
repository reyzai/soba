import type { JsonBodyType } from 'msw';

import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type { PairComparison } from '#server/version-changes.ts';
import type { RenderedBoard } from '#test/render/render-board.tsx';

import { BOARD as MAIN, openRoom, sendToBoard, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { answerBaseline, answerStories } from '#test/render/published-stories.ts';
import {
  findCard,
  findFrame,
  loadInOrder,
  loadPage,
  renderBoard,
  toBoard,
  toScreen,
  toStateId,
} from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

import type { Flow } from './flow.ts';
import type { BoardVersion, Screen } from './screens.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const TITLE = 'Settings/Members';
const BASELINE: BoardVersion = { board: MAIN, version: 'main' };
const BRANCH: BoardVersion = { board: 'branch:feat/invites', version: 'one' };
const PARENT = '3f0c5e1d9a7b42688c11d2e4f5a69b7031c8de94ab5260f7e3d1c0b9a8f76e54';
const NEXT: BoardVersion = { ...BRANCH, version: 'two' };
const BASELINE_PATH = '/api/boards/:board/versions/:version/baseline';

function toStates(names: readonly string[]): Screen['states'] {
  return toScreen(
    1,
    names.map((name) => ({ hasPresses: false, name })),
  ).states;
}

function toFlow(name: string, [from, to]: readonly [string, string]): Flow {
  return { name, steps: [{ action: 'Go', from: toStateId(from), to: toStateId(to) }] };
}

interface ComparedBoard {
  readonly baseline?: BoardVersion;
  readonly baselineFlows?: JsonBodyType;
  readonly baselineStates: readonly string[];
  readonly flows?: readonly Flow[];
  readonly isFirstVisit?: boolean;
  readonly states: readonly string[];
  readonly version?: BoardVersion;
}

// The first visit of a branch shows the new and the removed states alone.
function saveEarlierVisit(board: string): void {
  localStorage.setItem('soba-opened-boards', JSON.stringify([board]));
}

async function openCompared(board: ComparedBoard): Promise<RenderedBoard> {
  const { baseline = BASELINE, baselineFlows, baselineStates, version = BRANCH } = board;
  const { flows = [], isFirstVisit = false, states } = board;

  server.use(
    answerBaseline(version, baseline),
    ...answerStories({
      ...baseline,
      flows: baselineFlows,
      states: baselineStates,
      title: TITLE,
    }),
  );

  if (!isFirstVisit) {
    saveEarlierVisit(version.board);
  }

  await openRoom();

  return renderBoard({
    boards: [toBoard(version.board)],
    flows,
    states: toStates(states),
    version,
  });
}

// The board of a branch that added one state and removed one.
async function openBranch(): Promise<RenderedBoard> {
  const board = await openCompared({
    baselineStates: ['Full', 'Empty', 'Trial'],
    states: ['Full', 'Empty', 'Invited'],
  });

  await screen.findByRole('button', { name: 'Changes 2' });

  return board;
}

async function pickChanges(name: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /^Changes/u }));
  await user.click(await screen.findByRole('menuitemradio', { name }));
}

async function filterChanges(): Promise<void> {
  await pickChanges('Whole branch');
}

// The one state that the baseline does not have.
async function expectInvitedAlone(): Promise<void> {
  expect(await screen.findByRole('button', { name: 'Changes 1' })).toBeTruthy();
  expect(within(findCard('Invited')).getByText('New')).toBeTruthy();
}

function listTreeRows(): readonly (string | null)[] {
  const tree = screen.getByRole('navigation', { name: 'Screens' });

  return within(tree)
    .getAllByRole('link')
    .map((link) => link.textContent);
}

function listPageNames(): readonly string[] {
  return [...document.querySelectorAll('iframe')].map(({ title }) => title);
}

async function waitForPages(...names: readonly string[]): Promise<void> {
  await waitFor(() => {
    expect(listPageNames()).toStrictEqual(names);
  });
}

async function showVersions(state: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: `More for ${state}` }));
  await user.click(await screen.findByRole('menuitem', { name: 'Versions' }));
  await waitForPages('Before', 'Now');
}

describe('The board of a branch', () => {
  it('marks each state that main does not have', async () => {
    await openBranch();

    expect(listTreeRows()).toStrictEqual(['Members3 states', 'Full', 'Empty', 'InvitedNew']);
    expect(within(findCard('Invited')).getByText('New')).toBeTruthy();
    expect(within(findCard('Full')).queryByText('New')).toBeNull();
  });

  it('shows the new and the removed states alone, and still each page on the canvas', async () => {
    await openBranch();
    await filterChanges();

    expect(listTreeRows()).toStrictEqual(['Members2 states', 'InvitedNew', 'TrialRemoved']);
    expect(listPageNames()).toStrictEqual(['Full', 'Empty', 'Invited']);
  });

  it('shows each state again without the filter', async () => {
    await openBranch();
    await filterChanges();
    await pickChanges('All states');

    expect(screen.queryByText('Whole branch')).toBeNull();
    expect(listTreeRows()).toStrictEqual(['Members3 states', 'Full', 'Empty', 'InvitedNew']);
  });

  it('shows the new and the removed states alone on the first visit', async () => {
    const compared = { baselineStates: ['Full', 'Trial'], states: ['Full', 'Invited'] };

    await openCompared({ ...compared, isFirstVisit: true });

    expect(await screen.findByText('Whole branch')).toBeTruthy();
    expect(listTreeRows()).toStrictEqual(['Members2 states', 'InvitedNew', 'TrialRemoved']);

    cleanup();

    renderBoard({
      boards: [toBoard(BRANCH.board)],
      states: toStates(compared.states),
      version: BRANCH,
    });

    expect(await screen.findByRole('button', { name: 'Changes 2' })).toBeTruthy();
    expect(listTreeRows()).toStrictEqual(['Members2 states', 'Full', 'InvitedNew']);
  });

  it('has no filter and no search of the pages in the Inbox', async () => {
    await openBranch();
    await filterChanges();

    const sidebar = screen.getByRole('navigation', { name: 'Screens' });

    await user.click(screen.getByRole('tab', { name: 'Inbox' }));

    expect(screen.queryByText('Whole branch')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Changes/u })).toBeNull();
    expect(within(sidebar).queryByRole('button', { name: 'Search' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Screens' }));

    expect(await screen.findByText('Whole branch')).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: 'Search' })).toBeTruthy();
  });

  it('counts the open comments of a state that is gone', async () => {
    await openBranch();
    await filterChanges();
    await openRoom([toThread({ id: 72, state: 'Trial' })]);

    expect(await screen.findByRole('link', { name: 'Trial Removed 1 open comment' })).toBeTruthy();
  });

  it('marks the new states also when the flows of main are not valid', async () => {
    await openCompared({
      baselineFlows: [{ name: 'Setup' }],
      baselineStates: ['Full'],
      states: ['Full', 'Invited'],
    });

    await expectInvitedAlone();
  });

  it('keeps the flows with a new state and the open flow beside the new states', async () => {
    location.hash = '#flow=Open';

    await openCompared({
      baselineStates: ['Full', 'Empty'],
      flows: [
        toFlow('Changed', ['Full', 'Invited']),
        toFlow('Same', ['Full', 'Empty']),
        toFlow('Open', ['Empty', 'Full']),
      ],
      states: ['Full', 'Empty', 'Invited'],
    });

    await filterChanges();

    const flows = within(screen.getByRole('tabpanel', { name: 'Flows' })).getAllByRole('link');

    expect(flows.map(({ textContent }) => textContent)).toStrictEqual(['Changed', 'Open']);
    expect(listTreeRows()).toEqual(expect.arrayContaining(['Members1 state', 'InvitedNew']));
  });

  it('has no filter when main has the same states', async () => {
    await openCompared({ baselineStates: ['Full'], states: ['Full'] });
    await waitForPages('Full');

    expect(screen.queryByRole('button', { name: /^Changes/u })).toBeNull();
  });

  it('keeps the marks of the comparison before until the new one is here', async () => {
    const { publish } = await openBranch();

    server.use(
      http.get(BASELINE_PATH.replace(':version', NEXT.version), async () => delay('infinite')),
    );

    await filterChanges();
    await publish(undefined, NEXT);

    expect(listTreeRows()).toStrictEqual(['Members2 states', 'InvitedNew', 'TrialRemoved']);
  });

  it('says so when the comparison does not load, and offers another try', async () => {
    server.use(http.get(BASELINE_PATH, () => HttpResponse.error()));
    await openRoom();
    renderBoard({ boards: [toBoard(BRANCH.board)], version: BRANCH });

    expect(await screen.findByText('The new and removed states did not load.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('marks no state as new when a Storybook of main does not load', async () => {
    server.use(
      http.get('*/versions/main/web/index.json', () => HttpResponse.error()),
      answerBaseline(BRANCH, BASELINE),
      ...answerStories({ ...BASELINE, states: ['Full'], title: TITLE }),
    );

    await openRoom();
    renderBoard({ boards: [toBoard(BRANCH.board)], version: BRANCH });

    expect(await screen.findByText('The new and removed states did not load.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Changes/u })).toBeNull();
  });
});

// The version that this browser showed at the end of a visit.
function saveSeenVersion({ board, version }: BoardVersion): void {
  const seen = { board, earlier: null, seenAt: Date.now() - HOUR_MS, version };

  localStorage.setItem('soba-seen-versions', JSON.stringify([seen]));
}

describe('The changes since the last visit', () => {
  it('compares with the version that the person saw last', async () => {
    const seen = { ...BRANCH, version: 'zero' };

    saveSeenVersion(seen);
    server.use(...answerStories({ ...seen, states: ['Full', 'Invited', 'Old'], title: TITLE }));

    await openCompared({ baselineStates: ['Full'], states: ['Full', 'Empty', 'Invited'] });
    await pickChanges('Since my last visit');

    await waitFor(() => {
      expect(listTreeRows()).toStrictEqual(['Members2 states', 'EmptyNew', 'OldRemoved']);
    });
  });

  it('is no choice while the board has no newer version', async () => {
    saveSeenVersion(BRANCH);
    await openBranch();
    await user.click(screen.getByRole('button', { name: 'Changes 2' }));

    expect(await screen.findByRole('menuitemradio', { name: 'Whole branch' })).toBeTruthy();
    expect(screen.queryByRole('menuitemradio', { name: 'Since my last visit' })).toBeNull();
  });
});

// The publisher of the board compared its pages with those of the commit before.
function answerCommit(
  readChangedIds: () => readonly string[] | null,
  readComparison: () => PairComparison | null = () => null,
): void {
  const { board, version } = BRANCH;
  const address = `/api/boards/${encodeURIComponent(board)}/versions/${version}`;

  server.use(
    http.get(`${address}/starts`, () =>
      HttpResponse.json({
        starts: ['branch', 'commit', 'question', 'uncommitted'].map((scope) => ({
          before: PARENT,
          now: null,
          scope,
        })),
      }),
    ),
    http.get(`${address}/changes`, () =>
      HttpResponse.json({ changedIds: readChangedIds(), comparison: readComparison() }),
    ),
    ...answerStories({ board, states: ['Full', 'Empty'], title: TITLE, version: PARENT }),
  );
}

// Two of the states are on both versions, and the publisher compared one of them.
const PART: PairComparison = {
  changedIds: [toStateId('Full')],
  checkedCount: 1,
  checkedIds: [toStateId('Full')],
  isEarlier: false,
  stateCount: 2,
  status: 'running',
};

async function expectMark(state: string, mark: string): Promise<void> {
  await waitFor(() => {
    expect(within(findCard(state)).getByText(mark)).toBeTruthy();
  });
}

async function openPart(comparison: PairComparison): Promise<RenderedBoard> {
  answerCommit(
    () => null,
    () => comparison,
  );

  const board = await openCompared({
    baselineStates: ['Full', 'Empty'],
    states: ['Full', 'Empty', 'Invited'],
  });

  await expectMark('Full', 'Changed');

  return board;
}

describe('A comparison that is not complete', () => {
  it('shows the pages that are compared, and never another one as unchanged', async () => {
    await openPart(PART);

    expect(within(findCard('Empty')).getByText('Not compared')).toBeTruthy();
    expect(within(findCard('Invited')).getByText('New')).toBeTruthy();
    expect(within(findCard('Full')).queryByText('Not compared')).toBeNull();

    await filterChanges();

    expect(await screen.findByText('Comparing the pages: 1 of 2')).toBeTruthy();
  });

  it('takes the marks away at the end', async () => {
    let comparison: PairComparison | null = PART;
    let changedIds: readonly string[] | null = null;

    answerCommit(
      () => changedIds,
      () => comparison,
    );

    await openCompared({ baselineStates: ['Full', 'Empty'], states: ['Full', 'Empty'] });
    await expectMark('Empty', 'Not compared');

    comparison = null;
    changedIds = [toStateId('Full')];
    await sendToBoard({ type: 'changes' });

    await waitFor(() => {
      expect(screen.queryByText('Not compared')).toBeNull();
    });

    expect(within(findCard('Full')).getByText('Changed')).toBeTruthy();
  });

  it.each([
    ['failed', 'The comparison failed.'],
    ['stopped', 'The computer that shares is gone.'],
  ] as const)('says that it %s, and keeps the pages', async (status, text) => {
    await openPart({ ...PART, status });
    await filterChanges();

    expect(await screen.findByText(text, { exact: false })).toBeTruthy();
    expect(screen.queryByText(/^Comparing/u)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Show all' }));

    expect(listPageNames()).toContain('Empty');
  });

  it('finds out alone that the computer went away', async () => {
    let status: PairComparison['status'] = 'running';

    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setInterval', 'clearInterval'] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    answerCommit(
      () => null,
      () => ({ ...PART, status }),
    );

    await openCompared({ baselineStates: ['Full', 'Empty'], states: ['Full', 'Empty'] });
    await expectMark('Full', 'Changed');

    // Nobody sends a message about it.
    status = 'stopped';
    vi.advanceTimersByTime(MINUTE_MS);
    await filterChanges();

    expect(await screen.findByText(/^The computer that shares is gone/u)).toBeTruthy();
  });

  it('says that the changes are the ones of an earlier version', async () => {
    await openPart({ ...PART, checkedIds: [], isEarlier: true, status: 'done' });
    await filterChanges();

    expect(
      await screen.findByText('These are the changes of an earlier version.', { exact: false }),
    ).toBeTruthy();
  });
});

describe('The changes of a shared branch', () => {
  it('offers each moment that the publisher compared with', async () => {
    answerCommit(() => []);
    await openCompared({ baselineStates: ['Full'], states: ['Full', 'Empty'] });
    await user.click(await screen.findByRole('button', { name: /^Changes/u }));
    await screen.findByRole('menuitemradio', { name: 'Last commit' });

    expect(
      screen.getAllByRole('menuitemradio').map(({ textContent }) => textContent),
    ).toStrictEqual([
      'All states',
      'Whole branch',
      'Uncommitted',
      'Last commit',
      'Since the last question',
    ]);
  });

  it('shows the pages that look different, once the publisher compared them', async () => {
    let changedIds: readonly string[] | null = null;

    answerCommit(() => changedIds);
    await openCompared({ baselineStates: ['Full'], states: ['Full', 'Empty', 'Invited'] });
    await pickChanges('Last commit');

    expect(await screen.findByText('Comparing the pages…')).toBeTruthy();

    changedIds = [toStateId('Empty')];
    await sendToBoard({ type: 'changes' });

    await waitFor(() => {
      expect(listTreeRows()).toStrictEqual(['Members2 states', 'EmptyChanged', 'InvitedNew']);
    });

    expect(screen.queryByText('Comparing the pages…')).toBeNull();
  });
});

describe('A state of a branch beside its page on main', () => {
  it('shows the page before and the page now', async () => {
    await openBranch();
    await showVersions('Empty');
    await loadInOrder(['Before', 'Now']);

    expect(findFrame('Before').src).toContain('/versions/main/web/iframe.html');
    expect(findFrame('Before').src).toContain('id=settings-members--empty&globals=theme:light');
    expect(findFrame('Now').src).toContain('iframe.html?Empty');
  });

  it('shows the new page before once main has another version', async () => {
    const { publish } = await openBranch();

    await showVersions('Empty');
    await loadInOrder(['Before', 'Now']);

    const baseline = { ...BASELINE, version: 'next' };

    server.use(
      answerBaseline(NEXT, baseline),
      ...answerStories({ ...baseline, states: ['Empty'], title: TITLE }),
    );

    await publish(undefined, NEXT);

    await waitFor(() => {
      expect(findFrame('Before').src).toContain('/versions/next/web/iframe.html');
    });

    await loadPage('Before');

    expect(findFrame('Now').src).toContain('iframe.html?Empty');
  });

  it('shows the page now as soon as a new version has the state again', async () => {
    const { publish } = await openBranch();
    const untilCompared = Promise.withResolvers<null>();

    server.use(
      http.get(BASELINE_PATH.replace(':version', NEXT.version), async () => {
        await untilCompared.promise;

        return HttpResponse.json({ baseline: BASELINE });
      }),
    );

    await filterChanges();
    await user.click(screen.getByRole('link', { name: 'Trial Removed' }));
    await waitForPages('Before');
    await publish(toStates(['Full', 'Empty', 'Trial']), NEXT);
    await loadPage('Before');
    untilCompared.resolve(null);
    await waitForPages('Before', 'Now');
    await loadPage('Now');
  });

  it('keeps the comments on the page now', async () => {
    await openBranch();
    await openRoom([toThread({ id: 71, state: 'Empty' })]);
    await showVersions('Empty');

    const pin = await screen.findByRole('button', { name: /^Comment by .*Wrong colour/u });

    expect(pin.closest('article')?.dataset['cardName']).toBe('Now');

    await user.keyboard('c');

    expect(await screen.findByRole('button', { name: 'Comment on Empty, Now' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Comment on Empty, Before' })).toBeNull();
  });

  it('is not there for a state that main does not have', async () => {
    await openBranch();
    await user.click(screen.getByRole('button', { name: 'More for Invited' }));

    expect(await screen.findByRole('menuitem', { name: 'Themes' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Versions' })).toBeNull();
  });

  it('shows the old page alone of a state that is gone', async () => {
    await openBranch();
    await filterChanges();
    await user.click(screen.getByRole('link', { name: 'Trial Removed' }));
    await waitForPages('Before');

    expect(within(findCard('Before')).getByText('Removed')).toBeTruthy();
  });

  it('shows the old page of a screen that is gone', async () => {
    const other = { ...toScreen(1), path: ['Settings', 'Billing'] };

    server.use(
      answerBaseline(BRANCH, BASELINE),
      ...answerStories({ ...BASELINE, states: ['Trial'], title: TITLE }),
    );

    saveEarlierVisit(BRANCH.board);
    await openRoom();
    renderBoard({ boards: [toBoard(BRANCH.board)], screens: [other], version: BRANCH });
    await filterChanges();
    await user.click(screen.getByRole('link', { name: 'Trial Removed' }));
    await waitForPages('Before');

    expect(screen.getByRole('heading', { name: 'Trial' })).toBeTruthy();
    // The board has no page of that screen, so the breadcrumb leads nowhere.
    expect(screen.queryByRole('link', { name: 'Members' })).toBeNull();
  });
});

describe('The board of main', () => {
  it('is compared with the version before', async () => {
    await openCompared({
      baseline: { board: MAIN, version: 'zero' },
      baselineStates: ['Full'],
      states: ['Full', 'Invited'],
      version: BASELINE,
    });

    await expectInvitedAlone();
    await pickChanges('Since the last version');

    expect(listTreeRows()).toStrictEqual(['Members1 state', 'InvitedNew']);
  });

  it('marks nothing in its first version', async () => {
    const untilAsked = Promise.withResolvers<null>();

    server.use(
      http.get(BASELINE_PATH, () => {
        untilAsked.resolve(null);

        return HttpResponse.json({ baseline: null });
      }),
    );

    await openRoom();
    renderBoard({ version: BASELINE });
    await untilAsked.promise;
    await loadInOrder(['Full', 'Empty']);

    expect(screen.queryByRole('button', { name: /^Changes/u })).toBeNull();
    expect(screen.queryByText('The new and removed states did not load.')).toBeNull();
  });
});
