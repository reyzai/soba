import { z } from 'zod';

import type { ReplyDraft, Thread, ThreadDraft, ThreadStatus } from '#server/thread.ts';

import { THREAD } from '#server/thread.ts';

import type { BoardRequest, RequestFailure } from './board-requests.ts';
import type { CommentText } from './mention.ts';

import { NO_ANSWER, sendBoardRequest } from './board-requests.ts';
import { config } from './config.ts';
import { LOCAL_BOARD } from './local-board.ts';
import { room } from './room.ts';
import { takeThreadAnswer } from './threads.ts';

const THREAD_ANSWER = z.object({ thread: THREAD });

const DELETED = 'This comment was deleted.';

const ERROR_TEXTS = new Map([
  ['BOARD_FULL', 'This board has no room for more comments. Delete some, then try again.'],
  ['REQUEST_ID_REUSED', 'This comment is on the board already. Delete this text.'],
  ['THREAD_FULL', 'This comment has no room for more replies. Start a new comment.'],
  ['UNKNOWN_COMMENT', DELETED],
  [
    'UNKNOWN_PERSON',
    'Somebody in this comment is not in the project any more. Remove the name, then send it again.',
  ],
  ['UNKNOWN_THREAD', DELETED],
]);

const LOCAL_ERROR_TEXTS = new Map([
  ...ERROR_TEXTS,
  [NO_ANSWER, `Soba does not run. Start it with ${config.commands.start}, then try again.`],
]);

// The deletion of a comment has no thread.
export type ThreadAnswer = RequestFailure | { readonly thread: Thread | null };

type ThreadChange = CommentText | ReplyDraft | ThreadDraft | { readonly status: ThreadStatus };

// The path starts at the threads of the board.
export interface ThreadRequest extends BoardRequest {
  readonly body?: ThreadChange;
}

// Sends a change of a thread, and keeps the changed thread. The board of a computer has no name here.
export async function sendThreadRequest(
  board: string | undefined,
  { path, ...request }: ThreadRequest,
): Promise<ThreadAnswer> {
  const outcome = await sendBoardRequest({
    ...request,
    answer: THREAD_ANSWER,
    errorTexts: board === undefined ? LOCAL_ERROR_TEXTS : ERROR_TEXTS,
    path: `/api/boards/${encodeURIComponent(board ?? LOCAL_BOARD)}/threads${path}`,
  });

  if ('error' in outcome) {
    return outcome;
  }

  const thread = outcome.answer?.thread ?? null;

  // The person can open another board before the answer is here.
  if (thread !== null && (board === undefined || board === room.board)) {
    takeThreadAnswer(thread, room.state.connection === 'open');
  }

  return { thread };
}
