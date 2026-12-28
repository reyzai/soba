import { afterEach, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { z } from 'zod';

import type { ReplyDraft, ThreadDraft } from '#server/thread.ts';

import { THREAD, THREAD_PAGE } from '#server/thread.ts';
import { watchFolders } from '#src/folder-stories.ts';
import { closeOpenPin } from '#src/open-comment.ts';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderBoard } from './render-board.tsx';

const THREADS = '/api/boards/this-mac/threads';

const ANSWER = z.object({ thread: THREAD });

const REPLY = page.getByRole('textbox', { name: 'Reply' });

async function sendFromOtherWindow(
  method: string,
  path: string,
  body?: ReplyDraft | ThreadDraft,
): Promise<Response> {
  return fetch(`${THREADS}${path}`, {
    ...(body !== undefined && { body: JSON.stringify(body) }),
    headers: { 'content-type': 'application/json' },
    method,
  });
}

// All test files share the server, and run beside each other. So only this one sends comments, and each test takes its
// own away.
afterEach(async () => {
  closeOpenPin();

  const response = await fetch(THREADS);
  const { threads } = THREAD_PAGE.parse(await response.json());

  await Promise.all(
    threads.map(async ({ comments, id }) =>
      sendFromOtherWindow('DELETE', `/${id}/comments/${comments[0]?.id}`),
    ),
  );
});

// The server is the one of a computer, and the browser holds its stream.
it('shows the comments of another window at once, and takes a deleted one away', async () => {
  const screen = await renderBoard(WIDE_WINDOW_PX);

  onTestFinished(watchFolders(() => undefined));

  const created = await sendFromOtherWindow('POST', '', {
    anchor: null,
    place: '{"screen":"Settings / Members","state":"Full"}',
    point: { x: 10, y: 20 },
    text: 'Too low',
  });

  const { comments, id } = ANSWER.parse(await created.json()).thread;
  const toggle = screen.getByRole('button', { name: 'Comments, 1 open' });

  await toggle.click();

  const list = screen.getByRole('complementary', { name: 'Comments' });

  await expect.element(list.getByText('Too low')).toBeVisible();

  await sendFromOtherWindow('POST', `/${id}/comments`, { text: 'And too small' });
  await expect.element(list.getByText(/1 reply/u)).toBeVisible();

  await sendFromOtherWindow('DELETE', `/${id}/comments/${comments[0]?.id}`);
  await expect.element(list.getByText('No comments yet')).toBeVisible();
});

it('keeps the caret in the field through a send, for the next reply', async () => {
  await renderBoard(WIDE_WINDOW_PX);
  await userEvent.keyboard('c');
  await page.getByRole('button', { name: 'Comment on Full' }).click();
  await expect.element(page.getByRole('textbox', { name: 'Add a comment' })).toHaveFocus();
  await userEvent.keyboard('Too dark{Enter}');
  await REPLY.click();
  await userEvent.keyboard('First{Enter}');

  await expect
    .element(page.getByRole('region', { name: 'Comment' }).getByText('First'))
    .toBeVisible();

  await expect.poll(() => REPLY.element().textContent).toBe('');
  await expect.element(REPLY).toHaveFocus();
  await userEvent.keyboard('Second');
  await expect.element(REPLY).toHaveTextContent('Second');
});
