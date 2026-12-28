import { expect, it, onTestFinished } from 'vitest';
import { z } from 'zod';

import type { ReplyDraft, ThreadDraft } from '#server/thread.ts';

import { THREAD } from '#server/thread.ts';
import { watchFolders } from '#src/folder-stories.ts';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderBoard } from './render-board.tsx';

const THREADS = '/api/boards/this-mac/threads';

const ANSWER = z.object({ thread: THREAD });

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
