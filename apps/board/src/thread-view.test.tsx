import { act, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';

import { ALICE, sendToBoard, server, THREADS_PATH } from '#test/render/board-server.ts';
import { openThread, user, waitForFocus } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

const COMMENT_PATH = `${THREADS_PATH}/:id/comments/:commentId`;

// The browser asks before it closes a board only when a listener stops this event.
function asksBeforeClose(): boolean {
  return !globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}

async function pickFromMenu(item: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Edit or delete' }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

async function confirmDeletion(): Promise<void> {
  const dialog = await screen.findByRole('alertdialog');

  await user.click(within(dialog).getByRole('button', { name: 'Delete comment' }));
}

describe('A thread that someone deletes while a person writes a reply', () => {
  it('gives the text back to the person, who can copy it', async () => {
    await openBoard([toThread({ id: 21 })]);
    await user.type(await openThread('Wrong colour'), 'I would keep it');
    await sendToBoard({ id: 21, type: 'thread-deleted' });

    const dialog = await screen.findByRole('alertdialog', { name: 'This comment was deleted' });
    const text = within(dialog).getByRole('textbox', { name: 'Your text' });

    expect(text).toHaveProperty('value', 'I would keep it');

    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    expect(asksBeforeClose()).toBe(true);

    await user.click(within(dialog).getByRole('button', { name: 'Copy text' }));

    await expect(navigator.clipboard.readText()).resolves.toBe('I would keep it');

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    expect(asksBeforeClose()).toBe(false);
  });

  it('ends without a word when the reply has no text', async () => {
    await openBoard([toThread({ id: 22 })]);
    await openThread('Wrong colour');
    await sendToBoard({ id: 22, type: 'thread-deleted' });

    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'Reply' })).toBeNull();
    });

    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

it('forgets the edit of a comment that its author deleted in another tab', async () => {
  const comments = [toComment({ id: 23 }), toComment({ author: ALICE, id: 24, text: 'I agree' })];

  await openBoard([toThread({ comments, id: 23 })]);
  await openThread('Wrong colour');
  await pickFromMenu('Edit');
  await user.type(await screen.findByRole('textbox', { name: 'Edit your comment' }), ' fully');

  expect(asksBeforeClose()).toBe(true);

  await sendToBoard({
    thread: toThread({ comments: comments.slice(0, 1), id: 23 }),
    type: 'thread',
  });

  expect(asksBeforeClose()).toBe(false);
});

it('leaves a thread deleted when the answer of an earlier reply comes after its deletion', async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();

  server.use(http.post(`${THREADS_PATH}/:id/comments`, async () => promise));

  await openBoard([
    toThread({ id: 25 }),
    toThread({ comments: [toComment({ id: 26, text: 'Too dark' })], id: 26 }),
  ]);

  await user.type(await openThread('Wrong colour'), 'I agree{Enter}');
  await sendToBoard({ id: 25, type: 'thread-deleted' });

  await act(async () => {
    resolve(HttpResponse.json({ thread: toThread({ id: 25 }) }, { status: 201 }));
    await promise;
  });

  await sendToBoard({
    thread: toThread({ comments: [toComment({ id: 26, text: 'Too bright' })], id: 26 }),
    type: 'thread',
  });

  await screen.findByRole('button', { hidden: true, name: /Too bright/u });

  expect(screen.queryByRole('button', { hidden: true, name: /Wrong colour/u })).toBeNull();
});

describe('The focus after a person deletes a comment', () => {
  // The live message of the deletion can come before the answer or after it.
  it.each([{ isMessageFirst: true }, { isMessageFirst: false }])(
    'goes to the reply field after a reply, with the message first: $isMessageFirst',
    async ({ isMessageFirst }) => {
      const comments = [toComment({ id: 27 }), toComment({ author: ALICE, id: 28, text: 'Yes' })];

      async function removeReply(): Promise<void> {
        await sendToBoard({
          thread: toThread({ comments: comments.slice(0, 1), id: 27 }),
          type: 'thread',
        });
      }

      server.use(
        http.delete(COMMENT_PATH, async () => {
          if (isMessageFirst) {
            await removeReply();
          }

          return new HttpResponse(null, { status: 204 });
        }),
      );

      await openBoard([toThread({ comments, id: 27 })]);

      const field = await openThread('Wrong colour');

      await pickFromMenu('Delete');
      await confirmDeletion();

      await waitFor(() => {
        expect(screen.queryByRole('alertdialog')).toBeNull();
      });

      if (!isMessageFirst) {
        await removeReply();
      }

      await waitForFocus(field);
    },
  );

  it.each([{ isMessageFirst: true }, { isMessageFirst: false }])(
    'goes to the page after the first comment, with the message first: $isMessageFirst',
    async ({ isMessageFirst }) => {
      const comments = [toComment({ author: ALICE, id: 29 })];

      server.use(
        http.delete(COMMENT_PATH, async () => {
          if (isMessageFirst) {
            await sendToBoard({ id: 29, type: 'thread-deleted' });
          }

          return new HttpResponse(null, { status: 204 });
        }),
      );

      await openBoard([toThread({ comments, id: 29 })]);
      await user.keyboard('c');
      await openThread('Wrong colour');
      await pickFromMenu('Delete');
      await confirmDeletion();

      await waitFor(() => {
        expect(screen.queryByRole('alertdialog')).toBeNull();
      });

      if (!isMessageFirst) {
        await sendToBoard({ id: 29, type: 'thread-deleted' });
      }

      await waitForFocus(screen.getByRole('button', { name: 'Comment on Full' }));
    },
  );
});
