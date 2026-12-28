import type { Author, Comment, Thread } from '#server/thread.ts';

import { BOB } from './board-server.ts';
import { SCREEN } from './render-board.tsx';

const CREATED_AT = '2026-12-27T01:00:00.000Z';

interface CommentOptions {
  readonly author?: Author;
  readonly id: number;
  readonly mentions?: Comment['mentions'];
  readonly text?: string;
}

export function toComment(options: CommentOptions): Comment {
  const { author = BOB, id, mentions, text = 'Wrong colour' } = options;

  return {
    author,
    createdAt: CREATED_AT,
    editedAt: null,
    id,
    ...(mentions !== undefined && { mentions }),
    text,
  };
}

interface ThreadOptions {
  readonly anchor?: Thread['anchor'];
  readonly comments?: Thread['comments'];
  readonly id: number;
  readonly state?: string;
  readonly view?: unknown;
}

// A thread of Bob on the state `Full`. Its first comment has the ID of the thread.
export function toThread(options: ThreadOptions): Thread {
  const { anchor = null, id, state = 'Full', view = null } = options;

  return {
    anchor,
    comments: options.comments ?? [toComment({ id })],
    id,
    place: JSON.stringify({ screen: SCREEN, state, view }),
    point: { x: 10, y: 20 },
    status: 'open',
  };
}
