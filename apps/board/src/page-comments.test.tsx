import type { Anchor } from '@soba/bridge';

import { screen, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { expect, it } from 'vitest';

import type { ThreadDraft } from '#server/thread.ts';

import { openRoom, sendToBoard, server, THREADS_PATH } from '#test/render/board-server.ts';
import {
  findNewCommentField,
  openThread,
  pressPage,
  user,
  waitForFocus,
} from '#test/render/commands.ts';
import { loadPage, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

import { toBoardThread } from './board-thread.ts';

const FIRST_NEW_ID = 100;

const ELEMENT = { offset: { x: 0.5, y: 0.5 }, row: null, selector: 'main > button', tag: 'button' };

// Takes the new threads as the server does, and keeps what the board sent.
function collectDrafts(): readonly ThreadDraft[] {
  const drafts: ThreadDraft[] = [];

  server.use(
    http.post<never, ThreadDraft>(THREADS_PATH, async ({ request }) => {
      const draft = await request.json();
      const id = FIRST_NEW_ID + drafts.push(draft);

      return HttpResponse.json(
        {
          thread: {
            ...toThread({ comments: [toComment({ id, text: draft.text })], id }),
            ...draft,
          },
        },
        { status: 201 },
      );
    }),
  );

  return drafts;
}

async function sendComment(
  drafts: readonly ThreadDraft[],
  text = 'Too dark',
): Promise<ThreadDraft> {
  const count = drafts.length;

  await user.click(await findNewCommentField());
  await user.paste(text);
  await user.keyboard('{Enter}');

  await waitFor(() => {
    expect(drafts).toHaveLength(count + 1);
  });

  const draft = drafts.at(-1);

  if (draft === undefined) {
    throw new Error('The server got no comment.');
  }

  return draft;
}

function readElement({ anchor }: ThreadDraft): Anchor | null | undefined {
  return toBoardThread({ ...toThread({ id: 1 }), anchor }).anchor?.element;
}

it('places a comment with the first press after the open thread was deleted', async () => {
  await openBoard([toThread({ id: 1 })]);
  await user.keyboard('c');
  await openThread('Wrong colour');
  await sendToBoard({ id: 1, type: 'thread-deleted' });
  await pressPage('Full');

  await waitForFocus(await findNewCommentField());
});

it('places a comment with the first press after the list closed over a thread with no page', async () => {
  await openBoard([toThread({ id: 2, state: 'Removed' })]);
  await user.click(screen.getByRole('button', { name: /^Comments/u }));
  await user.click(await screen.findByRole('button', { name: /Wrong colour/u }));
  await user.click(screen.getByRole('button', { name: 'Close comments' }));
  await user.keyboard('c');
  await pressPage('Full');

  await waitForFocus(await findNewCommentField());
});

it('places nothing with the press that closes a thread', async () => {
  await openBoard([toThread({ id: 3 })]);
  await user.keyboard('c');
  await openThread('Wrong colour');
  await pressPage('Empty');

  await waitFor(() => {
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

it('moves the place of a comment with the arrow keys, and Enter takes it', async () => {
  const drafts = collectDrafts();

  await openBoard();
  await user.keyboard('c');
  await screen.findByRole('button', { name: 'Comment on Full' });
  await user.keyboard('{ArrowRight}{Shift>}{ArrowDown}{/Shift}{Enter}');

  const { point } = await sendComment(drafts);

  // From the middle of the page, one step to the right and one long step down.
  expect(point).toStrictEqual({ x: 522, y: 434 });
});

it('takes the element of a comment from its own page only', async () => {
  const drafts = collectDrafts();
  const { empty, full } = await openBoard();

  await user.keyboard('c');
  await pressPage('Full', { x: 10, y: 10 });
  await user.keyboard('{Escape}');
  await pressPage('Empty', { x: 30, y: 30 });
  await full.send({ anchor: ELEMENT, point: { x: 10, y: 10 }, type: 'anchor' });
  await full.send({ anchor: ELEMENT, point: { x: 30, y: 30 }, type: 'anchor' });

  expect(readElement(await sendComment(drafts))).toBeNull();

  await pressPage('Empty', { x: 40, y: 40 });
  await pressPage('Empty', { x: 40, y: 40 });
  await empty.send({ anchor: ELEMENT, point: { x: 40, y: 40 }, type: 'anchor' });
  await empty.send({ anchor: null, point: { x: 40, y: 40 }, type: 'anchor' });

  expect(readElement(await sendComment(drafts))).toStrictEqual(ELEMENT);
});

it('asks a page for the element of a comment that came while the page loaded', async () => {
  await openRoom();
  renderBoard();

  await waitFor(() => {
    expect(document.querySelectorAll('iframe')).toHaveLength(2);
  });

  await user.keyboard('c');
  await pressPage('Full', { x: 10, y: 10 });
  await findNewCommentField();

  const page = await loadPage('Full');

  await waitFor(() => {
    expect(page.received).toContainEqual({ point: { x: 10, y: 10 }, type: 'find-anchor' });
  });
});

it('asks a page for the places of the same elements once, however often the page answers', async () => {
  const { full } = await openBoard([toThread({ id: 5 })]);

  function countQuestions(): number {
    return full.received.filter(({ type }) => type === 'anchors').length;
  }

  await waitFor(() => {
    expect(countQuestions()).toBeGreaterThan(0);
  });

  const questionCount = countQuestions();

  await full.send({ points: [], type: 'anchor-points' });
  await full.send({ points: [], type: 'anchor-points' });

  expect(countQuestions()).toBe(questionCount);
});

it('leaves the focus in a comment when a new build comes', async () => {
  const { publish } = await openBoard([toThread({ id: 4 })]);

  await user.keyboard('c');

  const field = await openThread('Wrong colour');

  await user.type(field, 'Which one');
  await publish();
  await loadPage('Full');

  expect(field.isConnected).toBe(true);
  expect(document.activeElement).toBe(field);
});

it('keeps the text of a new comment for the next press', async () => {
  const drafts = collectDrafts();

  await openBoard();
  await user.keyboard('c');
  await pressPage('Full', { x: 10, y: 10 });
  await user.type(await findNewCommentField(), 'Too dark');
  await user.keyboard('{Escape}');
  await pressPage('Empty', { x: 30, y: 30 });

  const { point, text } = await sendComment(drafts, ' here');

  expect({ point, text }).toStrictEqual({ point: { x: 30, y: 30 }, text: 'Too dark here' });
});

it('drops a new comment with no text when a person closes it', async () => {
  await openBoard();
  await user.keyboard('c');
  await pressPage('Full');
  await findNewCommentField();
  await user.keyboard('{Escape}');

  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Your new comment' })).toBeNull();
  });
});

it('opens the thread of a new comment once the server has it', async () => {
  const drafts = collectDrafts();

  await openBoard();
  await user.keyboard('c');
  await pressPage('Full');
  await sendComment(drafts);

  await waitFor(() => {
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Reply' }));
  });
});

it('gives the button back after its own answer, also when a flight of the canvas never ends', async () => {
  const thread = toThread({ id: 71 });

  server.use(
    http.patch(`${THREADS_PATH}/:id`, () =>
      HttpResponse.json({ thread: { ...thread, status: 'resolved' } }),
    ),
  );

  await openBoard([thread]);
  // The second flight stops the first one, which then tells no end.
  await user.click(screen.getByRole('button', { name: 'Zoom in' }));
  await user.click(screen.getByRole('button', { name: 'Zoom in' }));
  await openThread('Wrong colour');
  await user.click(screen.getByRole('button', { name: 'Resolve' }));
  await sendToBoard({ thread: { ...thread, status: 'resolved' }, type: 'thread' });

  const button = await screen.findByRole('button', { name: 'Reopen' });

  await waitFor(() => {
    expect(button.getAttribute('aria-disabled')).not.toBe('true');
  });
});
