import { z } from 'zod';

import type { RequestFailure } from './board-requests.ts';

import { NO_ANSWER, sendBoardRequest } from './board-requests.ts';

const DELETION_ERRORS = new Map([[NO_ANSWER, 'The server did not answer. Try again.']]);

// Only the person of a live board deletes it. Everybody loses it, with its comments.
export async function deleteBoard(name: string): Promise<RequestFailure | null> {
  const answer = await sendBoardRequest({
    answer: z.null(),
    errorTexts: DELETION_ERRORS,
    method: 'DELETE',
    path: `/api/boards/${encodeURIComponent(name)}`,
  });

  return 'error' in answer ? answer : null;
}
