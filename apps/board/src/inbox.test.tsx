import type { MockInstance } from 'vitest';

import { openView } from '@soba/desktop/scripts/open-view';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InboxItem } from '#server/inbox.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import { ALICE, BOARD, BOB, openRoom, sendToBoard, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { openPage, SHOP, toProject } from '#test/render/open-server-page.tsx';
import { answerBaseline, answerStories } from '#test/render/published-stories.ts';
import { toBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

import { closeCommentList } from './open-comment-list.ts';
import { closeOpenPin } from './open-comment.ts';

const VERSION = 'one';
const UDON_THREAD = toThread({ id: 73 });
const OWN_THREAD = toThread({ id: 74 });
const MAIN = { ...toBoard(BOARD), version: VERSION };

const MENU: PublishedBoard = {
  ...toBoard('live:person-bob:0123456789abcdef'),
  owner: BOB.name,
  ownerId: BOB.id,
  title: 'feat/new-menu',
  version: VERSION,
};

function toItem(item: Partial<InboxItem> = {}): InboxItem {
  return {
    author: BOB,
    board: BOARD,
    commentId: 72,
    createdAt: '2026-12-29T10:00:00.000Z',
    reason: 'mention',
    text: 'Too low?',
    threadId: 72,
    ...item,
  };
}

function answerInbox(items: readonly InboxItem[]): void {
  server.use(http.get('/api/inbox', () => HttpResponse.json({ items })));
}

function answerMenuBoard(): void {
  server.use(
    answerBaseline({ board: MENU.name, version: VERSION }, null),
    ...answerStories({
      board: MENU.name,
      states: ['Full', 'Invited'],
      title: 'Settings/Members',
      version: VERSION,
    }),
  );
}

async function openInbox(count: number): Promise<HTMLElement> {
  const name = count === 0 ? 'Inbox' : `Inbox, ${String(count)} unread`;

  await user.click(await screen.findByRole('tab', { name }));

  return screen.findByRole('tabpanel', { name });
}

let openAddress: MockInstance<(address: string | URL) => void>;

beforeEach(() => {
  openAddress = vi.spyOn(location, 'assign');
});

afterEach(() => {
  act(() => {
    closeOpenPin();
    closeCommentList();
    history.replaceState(null, '', '/');
  });

  vi.restoreAllMocks();
});

describe('the Inbox in the sidebar', () => {
  it('says what concerns the person, from every board', async () => {
    answerInbox([
      toItem({ board: MENU.name }),
      toItem({ board: 'admin:branch:main', reason: 'reply', threadId: 2 }),
      toItem({
        author: { ...ALICE, agentName: 'Udon' },
        reason: 'reply',
        threadId: UDON_THREAD.id,
      }),
      toItem({ reason: 'comment', threadId: OWN_THREAD.id }),
    ]);

    await openPage([toProject('admin', { name: 'Admin' }), SHOP], [MAIN, MENU]);
    await openRoom([UDON_THREAD, OWN_THREAD]);

    await sendToBoard({
      next: null,
      threads: [UDON_THREAD, OWN_THREAD],
      type: 'threads',
      unreadThreadIds: [UDON_THREAD.id, OWN_THREAD.id],
    });

    await user.click(await screen.findByRole('tab', { name: 'Inbox, 4 unread' }));

    const list = await screen.findByRole('tabpanel', { name: 'Inbox, 4 unread' });
    const rows = within(list).getAllByRole('listitem');

    expect(rows.map(({ textContent }) => textContent)).toStrictEqual([
      expect.stringMatching(/Bob Brown mentioned you.*Too low\?feat\/new-menu·/u),
      expect.stringMatching(/Bob Brown replied.*Admin·/u),
      expect.stringMatching(/Udon replied.*main·/u),
      expect.stringMatching(/Bob Brown commented.*main·/u),
    ]);
  });

  it('is empty when nothing waits', async () => {
    answerInbox([]);
    await openPage([SHOP], [MAIN]);

    expect(within(await openInbox(0)).getByText('Nothing new')).toBeTruthy();
  });

  it('opens a comment on this board, and the look at it takes it away', async () => {
    const thread = toThread({ id: 72, state: 'Empty' });

    answerInbox([toItem()]);
    await openPage([SHOP], [MAIN]);
    await openRoom([thread]);
    await sendToBoard({ isUnread: true, thread, type: 'thread' });
    await user.click(within(await openInbox(1)).getByRole('button', { name: /Bob Brown/u }));

    await waitFor(() => {
      expect(new URLSearchParams(location.hash.slice(1)).get('state')).toBe('Empty');
    });

    expect(location.hash).not.toContain('comment');

    await sendToBoard({ thread, type: 'thread' });

    expect(await screen.findByRole('tab', { name: 'Inbox' })).toBeTruthy();
  });

  it('opens a comment on another branch in place', async () => {
    answerMenuBoard();

    answerInbox([toItem({ board: MENU.name })]);
    await openPage([SHOP], [MAIN, MENU]);
    await openRoom([toThread({ id: 72, state: 'Invited' })]);
    await user.click(within(await openInbox(1)).getByRole('button', { name: /Bob Brown/u }));

    await waitFor(() => {
      expect(new URLSearchParams(location.hash.slice(1)).get('state')).toBe('Invited');
    });

    expect(location.hash).not.toContain('comment');
    expect(new URLSearchParams(location.search).get('board')).toBe(MENU.name);
    expect(openAddress).not.toHaveBeenCalled();
  });

  it('opens the comment of a notification of the app in place', async () => {
    answerMenuBoard();

    await openPage([SHOP], [MAIN, MENU]);
    await openRoom([toThread({ id: 72, state: 'Invited' })]);

    openView(
      `${location.origin}/?${new URLSearchParams({ board: MENU.name }).toString()}#comment=72`,
    );

    await waitFor(() => {
      expect(new URLSearchParams(location.hash.slice(1)).get('state')).toBe('Invited');
    });

    expect(new URLSearchParams(location.search).get('board')).toBe(MENU.name);
    expect(openAddress).not.toHaveBeenCalled();
  });

  it('loads the page for a comment in another project', async () => {
    answerInbox([toItem({ board: 'admin:branch:main', threadId: 9 })]);
    await openPage([toProject('admin', { name: 'Admin' }), SHOP], [MAIN]);
    await user.click(within(await openInbox(1)).getByRole('button', { name: /Bob Brown/u }));

    expect(openAddress).toHaveBeenCalledWith(
      expect.stringMatching(/\?board=admin%3Abranch%3Amain#.*comment=9$/u),
    );
  });
});

describe('an address with a comment', () => {
  it('opens the list for a comment whose page state is gone', async () => {
    history.replaceState(null, '', '/#comment=72');
    await openPage([SHOP], [MAIN]);
    await openRoom([toThread({ id: 72, state: 'Gone' })]);

    const list = await screen.findByRole('complementary', { name: 'Comments' });

    expect(
      within(list).getByText('The page state of this comment is not on the board now.'),
    ).toBeTruthy();
  });

  it('says that somebody deleted the comment', async () => {
    history.replaceState(null, '', '/#comment=72');
    await openPage([SHOP], [MAIN]);

    expect(await screen.findByText('Somebody deleted this comment.')).toBeTruthy();
    expect(location.hash).not.toContain('comment');
  });
});
