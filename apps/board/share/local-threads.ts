import type { ServerMessage } from '#server/board-messages.ts';
import type { ThreadBoard } from '#server/thread-api.ts';
import type { CommentAddress, DeletionOutcome, ThreadOutcome } from '#server/thread-store.ts';
import type {
  Author,
  CommentDraft,
  ReplyDraft,
  Thread,
  ThreadDraft,
  ThreadPage,
  ThreadQuery,
  ThreadStatus,
} from '#server/thread.ts';

import { findPersonMentions } from '#server/mention.ts';
import { migrate } from '#server/migrations.ts';
import { ThreadStore } from '#server/thread-store.ts';
import { LOCAL_PERSON_ID } from '#src/local-board.ts';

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
    const unreadIds = new Set(this.#store.listUnreadThreadIds(LOCAL_PERSON_ID));
    const unreadThreadIds = page.threads.flatMap(({ id }) => (unreadIds.has(id) ? [id] : []));

    yield { ...page, type: 'threads', ...(unreadThreadIds.length > 0 && { unreadThreadIds }) };

    if (page.next !== null) {
      yield* this.listMessages(page.next);
    }
  }

  public createThread(draft: ThreadDraft, author: Author): ThreadOutcome {
    return this.#changeText(draft, () => this.#store.createThread(draft, author));
  }

  public addReply(threadId: number, draft: ReplyDraft, author: Author): ThreadOutcome {
    return this.#changeText(draft, () => this.#store.addReply(threadId, draft, author));
  }

  public setThreadStatus(threadId: number, status: ThreadStatus): ThreadOutcome {
    return this.#change(() => this.#store.setStatus(threadId, status));
  }

  public editComment(
    address: CommentAddress,
    draft: CommentDraft,
    personId: string,
  ): ThreadOutcome {
    return this.#changeText(draft, () => this.#store.editComment(address, draft, personId));
  }

  public markRead(threadId: number, personId: string): void {
    const thread = this.#sql.runTransaction(() => this.#store.markRead(threadId, personId));

    if (thread !== undefined) {
      this.#announceThread(thread);
    }
  }

  public deleteComment(address: CommentAddress, personId: string): DeletionOutcome {
    const outcome = this.#sql.runTransaction(() => this.#store.deleteComment(address, personId));

    if ('thread' in outcome) {
      if (outcome.thread === null) {
        this.#announce({ id: address.threadId, type: 'thread-deleted' });
      } else {
        this.#announceThread(outcome.thread);
      }
    }

    return outcome;
  }

  // Nobody else is on this board, so a comment can mention agents alone.
  #changeText({ mentions }: CommentDraft, run: () => ThreadOutcome): ThreadOutcome {
    return findPersonMentions(mentions).length > 0
      ? { error: 'UNKNOWN_PERSON' }
      : this.#change(run);
  }

  #change(run: () => ThreadOutcome): ThreadOutcome {
    const outcome = this.#sql.runTransaction(run);

    if ('thread' in outcome) {
      this.#announceThread(outcome.thread);
    }

    return outcome;
  }

  #announceThread(thread: Thread): void {
    const isUnread = this.#store.isUnread(thread.id, LOCAL_PERSON_ID);

    this.#announce({ ...(isUnread && { isUnread }), thread, type: 'thread' });
  }
}
