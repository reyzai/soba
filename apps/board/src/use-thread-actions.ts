import type { ReplyDraft, ThreadStatus } from '#server/thread.ts';

import type { CommentText } from './mention.ts';
import type { PinDraft } from './open-comment.ts';
import type { ThreadAnswer, ThreadRequest } from './thread-requests.ts';

import { useBoard } from './board-context.ts';
import { writeThreadAnchor, writeThreadPlace } from './board-thread.ts';
import { sendThreadRequest } from './thread-requests.ts';

export interface CommentAddress {
  readonly commentId: number;
  readonly threadId: number;
}

interface ThreadActions {
  readonly addReply: (threadId: number, reply: ReplyDraft) => Promise<ThreadAnswer>;
  readonly createThread: (pin: PinDraft, comment: ReplyDraft) => Promise<ThreadAnswer>;
  readonly deleteComment: (address: CommentAddress) => Promise<ThreadAnswer>;
  readonly editComment: (address: CommentAddress, comment: CommentText) => Promise<ThreadAnswer>;
  readonly setStatus: (threadId: number, status: ThreadStatus) => Promise<ThreadAnswer>;
}

export function useThreadActions(): ThreadActions {
  const { name: boardName = '' } = useBoard();

  async function send({ path, ...request }: ThreadRequest): Promise<ThreadAnswer> {
    const threads = `/api/boards/${encodeURIComponent(boardName)}/threads`;

    return sendThreadRequest({ ...request, path: `${threads}${path}` });
  }

  return {
    addReply: async (threadId, reply) =>
      send({ body: reply, method: 'POST', path: `/${threadId}/comments` }),
    createThread: async ({ element, page, place, point }, comment) =>
      send({
        body: {
          ...comment,
          anchor: writeThreadAnchor(element ?? null, page),
          place: writeThreadPlace(place),
          point,
        },
        method: 'POST',
        path: '',
      }),
    deleteComment: async ({ commentId, threadId }) =>
      send({ method: 'DELETE', path: `/${threadId}/comments/${commentId}` }),
    editComment: async ({ commentId, threadId }, comment) =>
      send({ body: comment, method: 'PATCH', path: `/${threadId}/comments/${commentId}` }),
    setStatus: async (threadId, status) =>
      send({ body: { status }, method: 'PATCH', path: `/${threadId}` }),
  };
}
