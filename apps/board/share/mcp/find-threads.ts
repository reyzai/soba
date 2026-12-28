import type { Thread, ThreadQuery } from '#server/thread.ts';

import type { CommentBoard } from './comment-board.ts';

interface ThreadSearch extends ThreadQuery {
  readonly isWanted: (thread: Thread) => boolean;
  // The search ends after more threads than this.
  readonly maxCount: number;
}

// The threads in the order of their creation. The server gives them in parts.
export async function findThreads(
  board: CommentBoard,
  search: ThreadSearch,
): Promise<readonly Thread[]> {
  const { after, isWanted, maxCount, status } = search;
  const { next, threads } = await board.client.listThreads({ after, status });
  const found = threads.filter((thread) => isWanted(thread));

  if (next === null || found.length > maxCount) {
    return found;
  }

  const others = await findThreads(board, {
    ...search,
    after: next,
    maxCount: maxCount - found.length,
  });

  return [...found, ...others];
}

async function readThread(board: CommentBoard, id: number): Promise<Thread | undefined> {
  const { threads } = await board.client.listThreads({ after: id - 1 });

  return threads.find((candidate) => candidate.id === id);
}

export async function hasThread(board: CommentBoard, id: number): Promise<boolean> {
  return (await readThread(board, id)) !== undefined;
}

export async function findThread(board: CommentBoard, id: number): Promise<Thread> {
  const thread = await readThread(board, id);

  if (thread === undefined) {
    throw new Error(`The board ${board.name} has no thread ${id}.`);
  }

  return thread;
}
