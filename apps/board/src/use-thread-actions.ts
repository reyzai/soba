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
  // Tells the server that the person looked at the thread. A failure leaves the mark, and the next look tries again.
  readonly markRead: (threadId: number) => Promise<ThreadAnswer>;
  readonly setStatus: (threadId: number, status: ThreadStatus) => Promise<ThreadAnswer>;
}

export function useThreadActions(): ThreadActions {
  const { name: board } = useBoard();

  async function send(request: ThreadRequest): Promise<ThreadAnswer> {
    return sendThreadRequest(board, request);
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
    markRead: async (threadId) => send({ method: 'POST', path: `/${threadId}/read` }),
    setStatus: async (threadId, status) =>
      send({ body: { status }, method: 'PATCH', path: `/${threadId}` }),
  };
}
