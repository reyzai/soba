import type { ServerMessage } from '#server/board-messages.ts';
import type { ThreadBoard } from '#server/thread-api.ts';
import type { CommentAddress, DeletionOutcome, ThreadOutcome } from '#server/thread-store.ts';
import type {
  Author,
  ReplyDraft,
  ThreadDraft,
  ThreadPage,
  ThreadQuery,
  ThreadStatus,
} from '#server/thread.ts';

import { migrate } from '#server/migrations.ts';
import { ThreadStore } from '#server/thread-store.ts';

import type { NodeSql } from './node-sql.ts';

type ThreadMessage = Extract<ServerMessage, { type: 'thread-deleted' | 'thread' | 'threads' }>;

// The threads of the board of this computer. Each change is one transaction, and goes to each open board.
export class LocalThreads implements ThreadBoard {
  readonly #announce: (message: ThreadMessage) => void;
  readonly #sql: NodeSql;
  readonly #store: ThreadStore;

  public constructor(sql: NodeSql, announce: (message: ThreadMessage) => void) {
    this.#announce = announce;
    this.#sql = sql;
    this.#store = new ThreadStore(sql);

    sql.runTransaction(() => {
      migrate(sql);
    });
  }

  public listThreads(query: ThreadQuery): ThreadPage {
    return this.#store.listThreads(query);
  }

  // All threads, as a board on a server sends them to a new page.
  public *listMessages(after = 0): Generator<ThreadMessage> {
    const page = this.listThreads({ after });

    yield { ...page, type: 'threads' };

    if (page.next !== null) {
      yield* this.listMessages(page.next);
    }
  }

  public createThread(draft: ThreadDraft, author: Author): ThreadOutcome {
    return this.#change(() => this.#store.createThread(draft, author));
  }

  public addReply(threadId: number, draft: ReplyDraft, author: Author): ThreadOutcome {
    return this.#change(() => this.#store.addReply(threadId, draft, author));
  }

  public setThreadStatus(threadId: number, status: ThreadStatus): ThreadOutcome {
    return this.#change(() => this.#store.setStatus(threadId, status));
  }

  public editComment(address: CommentAddress, text: string, personId: string): ThreadOutcome {
    return this.#change(() => this.#store.editComment(address, text, personId));
  }

  public deleteComment(address: CommentAddress, personId: string): DeletionOutcome {
    const outcome = this.#sql.runTransaction(() => this.#store.deleteComment(address, personId));

    if ('thread' in outcome) {
      this.#announce(
        outcome.thread === null
          ? { id: address.threadId, type: 'thread-deleted' }
          : { thread: outcome.thread, type: 'thread' },
      );
    }

    return outcome;
  }

  #change(run: () => ThreadOutcome): ThreadOutcome {
    const outcome = this.#sql.runTransaction(run);

    if ('thread' in outcome) {
      this.#announce({ thread: outcome.thread, type: 'thread' });
    }

    return outcome;
  }
}
