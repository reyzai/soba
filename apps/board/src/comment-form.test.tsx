import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';

import type { Thread } from '#server/thread.ts';

import { REPLY_DRAFT } from '#server/thread.ts';
import { server, THREADS_PATH } from '#test/render/board-server.ts';
import {
  findNewCommentField,
  openThread,
  pressPage,
  user,
  waitForFocus,
} from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

const REPLIES_PATH = `${THREADS_PATH}/:id/comments`;

function toAnswer(thread: Thread): HttpResponse<{ readonly thread: Thread }> {
  return HttpResponse.json({ thread }, { status: 201 });
}

// Holds the answer of each reply until the test gives one.
function holdReplies(): (answer: Response) => Promise<void> {
  const { promise, resolve } = Promise.withResolvers<Response>();

  server.use(http.post(REPLIES_PATH, async () => promise));

  return async (answer) => {
    await act(async () => {
      resolve(answer);
      await promise;
    });
  };
}

async function openThreadAgain(): Promise<HTMLElement> {
  await user.keyboard('{Escape}');

  await waitFor(() => {
    expect(screen.queryByRole('textbox', { name: 'Reply' })).toBeNull();
  });

  return openThread('Wrong colour');
}

describe('A reply that the server did not answer yet, in a thread that a person closed and opened again', () => {
  it('takes no new text, and leaves an empty field after the server has the reply', async () => {
    const answer = holdReplies();
    const thread = toThread({ id: 11 });

    await openBoard([thread]);
    await user.type(await openThread('Wrong colour'), 'First{Enter}');

    const field = await openThreadAgain();

    await user.type(field, ' and more');

    expect(field).toHaveProperty('value', 'First');

    await answer(toAnswer(thread));

    await waitFor(() => {
      expect(field).toHaveProperty('value', '');
    });

    await user.type(field, 'Second');

    expect(field).toHaveProperty('value', 'Second');
  });

  it('keeps the text and tells the problem after a failure', async () => {
    const answer = holdReplies();

    await openBoard([toThread({ id: 12 })]);
    await user.type(await openThread('Wrong colour'), 'First{Enter}');

    const field = await openThreadAgain();

    await answer(HttpResponse.json({}, { status: 500 }));
    await screen.findByText('The server has a problem. Try again.');
    await user.type(field, ' and more');

    expect(field).toHaveProperty('value', 'First and more');
  });
});

describe('A reply that the server refuses', () => {
  it.each([
    {
      answer: (): Response => HttpResponse.json({ error: 'THREAD_FULL' }, { status: 409 }),
      problem: 'a full thread',
      text: 'This comment has no room for more replies. Start a new comment.',
    },
    {
      answer: (): Response => HttpResponse.json({ error: 'UNKNOWN_THREAD' }, { status: 404 }),
      problem: 'a deleted thread',
      text: 'This comment was deleted.',
    },
    {
      answer: (): Response => HttpResponse.json({ error: 'REQUEST_ID_REUSED' }, { status: 422 }),
      problem: 'a comment that arrived the first time',
      text: 'This comment is on the board already. Delete this text.',
    },
    {
      answer: (): Response => HttpResponse.json({}, { status: 401 }),
      problem: 'a person who is signed out',
      text: 'You are signed out. Copy any unsent text, then reload the page.',
    },
    {
      answer: (): Response => HttpResponse.error(),
      problem: 'no connection',
      text: 'No answer from the server. Check your connection, then try again.',
    },
  ])('keeps its text and names $problem', async ({ answer, text }) => {
    server.use(http.post(REPLIES_PATH, answer));

    await openBoard([toThread({ id: 13 })]);

    const field = await openThread('Wrong colour');

    await user.clear(field);
    await user.type(field, 'I agree{Enter}');

    const problem = await screen.findByText(text);

    expect(problem.role).toBe('alert');
    expect(field).toHaveProperty('value', 'I agree');
  });
});

// Refuses the first request, and takes each later one. It hands out the IDs that the board sent.
function refuseFirst(path: string, thread: Thread): readonly unknown[] {
  const requestIds: unknown[] = [];

  server.use(
    http.post(path, async ({ request }) => {
      const { requestId } = REPLY_DRAFT.parse(await request.json());

      requestIds.push(requestId);

      return requestIds.length === 1 ? HttpResponse.error() : toAnswer(thread);
    }),
  );

  return requestIds;
}

interface RefusedReply {
  readonly field: HTMLElement;
  readonly requestIds: readonly unknown[];
}

// The text of the reply is still in its field.
async function sendRefusedReply(thread: Thread): Promise<RefusedReply> {
  const requestIds = refuseFirst(REPLIES_PATH, thread);

  await openBoard([thread]);

  const field = await openThread('Wrong colour');

  await user.type(field, 'I agree{Enter}');
  await screen.findByText(/^No answer from the server/u);

  return { field, requestIds };
}

describe('A second try of the same comment', () => {
  it('names the same request, and the next reply names another one', async () => {
    const { field, requestIds } = await sendRefusedReply(toThread({ id: 17 }));

    await user.type(field, '{Enter}');

    await waitFor(() => {
      expect(field).toHaveProperty('value', '');
    });

    await user.type(field, 'I agree{Enter}');

    await waitFor(() => {
      expect(requestIds).toStrictEqual([expect.any(String), requestIds[0], expect.any(String)]);
    });

    expect(requestIds.at(-1)).not.toBe(requestIds[0]);
  });

  it('names another request once its text changed', async () => {
    const { field, requestIds } = await sendRefusedReply(toThread({ id: 18 }));

    await user.type(field, ' now{Enter}');

    await waitFor(() => {
      expect(requestIds).toStrictEqual([expect.any(String), expect.any(String)]);
    });

    expect(requestIds[1]).not.toBe(requestIds[0]);
  });

  it('names the same request for a new comment', async () => {
    const requestIds = refuseFirst(THREADS_PATH, toThread({ id: 19 }));

    await openBoard();
    await user.keyboard('c');
    await pressPage('Full');
    await user.type(await findNewCommentField(), 'Wrong colour{Enter}');
    await screen.findByText(/^No answer from the server/u);
    await user.type(await findNewCommentField(), '{Enter}');

    await waitFor(() => {
      expect(requestIds).toStrictEqual([expect.any(String), requestIds[0]]);
    });
  });
});

it('sends nothing with the Enter that confirms a composed word', async () => {
  let sentCount = 0;

  server.use(
    http.post(REPLIES_PATH, () => {
      sentCount += 1;

      return toAnswer(toThread({ comments: [toComment({ id: 14 })], id: 14 }));
    }),
  );

  await openBoard([toThread({ id: 14 })]);

  const field = await openThread('Wrong colour');

  await user.type(field, 'かんじ');

  // Chrome and Firefox confirm within the composition, and Safari after its end.
  fireEvent.compositionStart(field);
  fireEvent.keyDown(field, { isComposing: true, key: 'Enter' });
  fireEvent.compositionEnd(field);
  fireEvent.keyDown(field, { key: 'Enter' });
  fireEvent.keyUp(field, { key: 'Enter' });

  expect(field).toHaveProperty('value', 'かんじ');
  expect(sentCount).toBe(0);

  await user.keyboard('{Enter}');

  await waitFor(() => {
    expect(field).toHaveProperty('value', '');
  });

  expect(sentCount).toBe(1);
  await waitForFocus(field);
});
