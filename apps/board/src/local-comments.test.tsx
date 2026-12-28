import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';

import { THREAD_DRAFT } from '#server/thread.ts';
import { server } from '#test/render/board-server.ts';
import { findNewCommentField, pressPage, user } from '#test/render/commands.ts';
import { loadPages, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

import { LOCAL_PERSON_ID } from './local-board.ts';

const THREADS_PATH = '/api/boards/this-mac/threads';

const ME = { id: LOCAL_PERSON_ID, isAgent: false, kind: 'person', name: 'Ada Byron' } as const;

const NOTE = 'These comments stay on your computer.';

// Takes a new thread as the board of a computer does.
function takeThreads(id: number): void {
  server.use(
    http.post(THREADS_PATH, async ({ request }) => {
      const draft = THREAD_DRAFT.parse(await request.json());
      const comments = [toComment({ author: ME, id, text: draft.text })];

      return HttpResponse.json(
        { thread: { ...toThread({ comments, id }), ...draft } },
        { status: 201 },
      );
    }),
  );
}

async function writeComment(text: string): Promise<HTMLElement> {
  renderBoard({ boards: [] });
  await loadPages();
  await user.keyboard('c');
  await pressPage('Full');

  const field = await findNewCommentField();

  await user.type(field, `${text}{Enter}`);

  return field;
}

describe('The board of a computer', () => {
  it('keeps a comment of its person, who can change it', async () => {
    takeThreads(1);
    await writeComment('Too dark');

    expect(await screen.findByRole('button', { name: 'Edit or delete' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Comments, 1 open' })).toBeTruthy();
  });

  it('says how to start Soba when it does not run, and keeps the text', async () => {
    server.use(http.post(THREADS_PATH, () => HttpResponse.error()));

    const field = await writeComment('Too light');
    const problem = await screen.findByRole('alert');

    expect(problem.textContent).toContain('Soba does not run. Start it with');
    expect(field).toHaveProperty('value', 'Too light');
  });

  it('says in the list that the comments stay on it', async () => {
    renderBoard({ boards: [] });
    await loadPages();
    await user.click(screen.getByRole('button', { name: /^Comments/u }));

    const list = within(await screen.findByRole('complementary', { name: 'Comments' }));

    expect(list.getByText(NOTE)).toBeTruthy();
  });
});

it('says nothing of a computer in the list of a server', async () => {
  await openBoard();
  await user.click(screen.getByRole('button', { name: /^Comments/u }));

  await waitFor(() => {
    expect(screen.getByRole('complementary', { name: 'Comments' })).toBeTruthy();
  });

  expect(screen.queryByText(NOTE)).toBeNull();
});
