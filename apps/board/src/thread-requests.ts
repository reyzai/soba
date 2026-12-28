import { z } from 'zod';

import type { ReplyDraft, Thread, ThreadDraft, ThreadStatus } from '#server/thread.ts';

import { THREAD } from '#server/thread.ts';

import type { BoardRequest, RequestFailure } from './board-requests.ts';
import type { CommentText } from './mention.ts';

import { sendBoardRequest } from './board-requests.ts';
import { room } from './room.ts';
import { takeThreadAnswer } from './threads.ts';

const THREAD_ANSWER = z.object({ thread: THREAD });

const DELETED = 'This comment was deleted.';

const ERROR_TEXTS = new Map([
  ['BOARD_FULL', 'This board has no room for more comments. Delete some, then try again.'],
  ['REQUEST_ID_REUSED', 'This comment is on the board already. Delete this text.'],
  ['THREAD_FULL', 'This comment has no room for more replies. Start a new comment.'],
  ['UNKNOWN_COMMENT', DELETED],
  ['UNKNOWN_THREAD', DELETED],
]);

// The deletion of a comment has no thread.
export type ThreadAnswer = RequestFailure | { readonly thread: Thread | null };

type ThreadChange = CommentText | ReplyDraft | ThreadDraft | { readonly status: ThreadStatus };

export interface ThreadRequest extends BoardRequest {
  readonly body?: ThreadChange;
}

// Sends a change of a thread, and keeps the changed thread.
export async function sendThreadRequest(request: ThreadRequest): Promise<ThreadAnswer> {
  const outcome = await sendBoardRequest({
    ...request,
    answer: THREAD_ANSWER,
    errorTexts: ERROR_TEXTS,
  });

  if ('error' in outcome) {
    return outcome;
  }

  const thread = outcome.answer?.thread ?? null;

  if (thread !== null) {
    takeThreadAnswer(thread, room.state.connection === 'open');
  }

  return { thread };
}
