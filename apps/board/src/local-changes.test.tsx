import type { JsonBodyType } from 'msw';

import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';

import { server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { findCard, renderBoard, toScreen, toStateId } from '#test/render/render-board.tsx';

import type { ChangeScope, LocalChanges } from './change-scope.ts';

import { localChanges } from './local-changes.ts';

const EARLIER = '/web~earlier';

const COMPARED: LocalChanges = {
  changedIds: [toStateId('Full')],
  checkedCount: 2,
  isDone: true,
  problem: null,
  stateCount: 2,
  storybooks: [{ path: EARLIER, prefix: 'web' }],
};

// The server of this computer, whose earlier build has the states Full, Empty and Trial.
function answerChanges(scope: ChangeScope, readAnswer: () => JsonBodyType): void {
  const entries = Object.fromEntries(
    ['Full', 'Empty', 'Trial'].map((name) => {
      const id = toStateId(name).replace('web/', '');

      return [id, { id, name, tags: [], title: 'Settings/Members' }];
    }),
  );

  server.use(
    http.get('/changes', () =>
      HttpResponse.json({ scopes: ['uncommitted', 'commit', 'question'] }),
    ),
    http.get(`/changes/${scope}`, () => HttpResponse.json(readAnswer())),
    http.post('/visits', () => new HttpResponse()),
    http.get(`${EARLIER}/index.json`, () => HttpResponse.json({ entries })),
    http.get(`${EARLIER}/flows.json`, () => HttpResponse.json([])),
  );
}

async function pickScope(name: string): Promise<void> {
  const { states } = toScreen(
    1,
    ['Full', 'Empty', 'Invited'].map((state) => ({ hasPresses: false, name: state })),
  );

  renderBoard({ boards: [], states });
  await user.click(await screen.findByRole('button', { name: /^Changes/u }));
  await user.click(await screen.findByRole('menuitemradio', { name }));
}

function listTreeRows(): readonly (string | null)[] {
  return within(screen.getByRole('navigation', { name: 'Screens' }))
    .getAllByRole('link')
    .map(({ textContent }) => textContent);
}

it('shows the states that look different beside the new and the removed ones', async () => {
  answerChanges('uncommitted', () => COMPARED);
  await pickScope('Uncommitted');

  expect(await screen.findByRole('button', { name: 'Changes 3' })).toBeTruthy();

  expect(listTreeRows()).toStrictEqual([
    'Members3 states',
    'FullChanged',
    'InvitedNew',
    'TrialRemoved',
  ]);

  expect(within(findCard('Full')).getByText('Changed')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Show all' }));

  expect(listTreeRows()).toStrictEqual(['Members3 states', 'Full', 'Empty', 'Invited']);
});

it('tells how far the comparison is, and shows what it found until then', async () => {
  let answer: LocalChanges = { ...COMPARED, changedIds: [], checkedCount: 1, isDone: false };

  answerChanges('commit', () => answer);
  await pickScope('Last commit');

  expect(await screen.findByText('Comparing 1 of 2')).toBeTruthy();
  expect(listTreeRows()).toStrictEqual(['Members2 states', 'InvitedNew', 'TrialRemoved']);

  answer = COMPARED;
  localChanges.readSoon();

  await waitFor(() => {
    expect(listTreeRows()).toContain('FullChanged');
  });

  expect(screen.queryByText('Comparing 1 of 2')).toBeNull();
});

it('says why there is no comparison, and still shows the new and the removed states', async () => {
  const problem = 'Google Chrome did not start.';

  answerChanges('question', () => ({ ...COMPARED, changedIds: [], problem }));
  await pickScope('Since my last question');

  expect(await screen.findByText(problem)).toBeTruthy();
  expect(listTreeRows()).toStrictEqual(['Members2 states', 'InvitedNew', 'TrialRemoved']);
});
