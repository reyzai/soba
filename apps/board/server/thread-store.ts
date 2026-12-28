import { createHash } from 'node:crypto';

import type { Sql, SqlValue } from '#server/sql.ts';
import type {
  Author,
  Comment,
  ReplyDraft,
  Thread,
  ThreadDraft,
  ThreadPage,
  ThreadQuery,
  ThreadStatus,
} from '#server/thread.ts';

import { readFirstRow } from '#server/sql.ts';
import { AUTHOR, THREAD_STATUS } from '#server/thread.ts';

const MAX_THREADS = 1000;
const MAX_COMMENTS = 100;

// A page of threads ends at the first of these two bounds. One thread more can lie over the second.
const MAX_PAGE_THREADS = 100;
const MAX_PAGE_LENGTH = 262_144;

// 24 hours. A page that tries again after that makes a second comment.
const REQUEST_ID_LIFETIME_MS = 86_400_000;

// A page tries again within minutes, and no team writes this many comments in that time.
const MAX_REQUEST_IDS = 1000;

export type ThreadError =
  | 'BOARD_FULL'
  | 'FORBIDDEN'
  | 'REQUEST_ID_REUSED'
  | 'THREAD_FULL'
  | 'UNKNOWN_BOARD'
  | 'UNKNOWN_COMMENT'
  | 'UNKNOWN_THREAD';

export interface ThreadFailure {
  readonly error: ThreadError;
}

export type ThreadOutcome = ThreadFailure | { readonly thread: Thread };

// No thread is left when it went with its first comment.
export type DeletionOutcome = ThreadFailure | { readonly thread: Thread | null };

export interface CommentAddress {
  readonly commentId: number;
  readonly threadId: number;
}

interface CommentRequest {
  readonly author: Author;
  readonly draft: ReplyDraft;
  // A request for a new thread names none.
  readonly threadId?: number;
}

interface ThreadRow extends Record<string, SqlValue> {
  readonly anchor: string | null;
  readonly id: number;
  readonly place: string;
  readonly status: string;
  readonly x: number;
  readonly y: number;
}

interface CommentRow extends Record<string, SqlValue> {
  readonly author: string;
  readonly created_at: string;
  readonly edited_at: string | null;
  readonly id: number;
  readonly text: string;
}

/*
 * The threads of one board, in the board's own SQLite. A board runs one call at a time, so the
 * calls have one order and no comment has two writers.
 */
export class ThreadStore {
  readonly #sql: Sql;

  public constructor(sql: Sql) {
    this.#sql = sql;
  }

  public listThreads({ after, status }: ThreadQuery): ThreadPage {
    const rows = [
      ...this.#sql.exec<ThreadRow>(
        'SELECT * FROM threads WHERE id > ? AND status = ifnull(?, status) ORDER BY id LIMIT ?',
        after,
        status ?? null,
        MAX_PAGE_THREADS + 1,
      ),
    ];

    const threads: Thread[] = [];

    let length = 0;

    for (const row of rows.slice(0, MAX_PAGE_THREADS)) {
      if (length >= MAX_PAGE_LENGTH) {
        break;
      }

      const thread = this.#toThread(row);

      threads.push(thread);
      length += JSON.stringify(thread).length;
    }

    const last = threads.at(-1);

    return { next: threads.length < rows.length && last !== undefined ? last.id : null, threads };
  }

  public countOpenThreads(): number {
    const { count } = readFirstRow(
      this.#sql.exec<{ count: number }>(
        "SELECT count(*) AS count FROM threads WHERE status = 'open'",
      ),
    );

    return count;
  }

  public createThread(draft: ThreadDraft, author: Author): ThreadOutcome {
    return this.#runOnce({ author, draft }, () => this.#createThread(draft, author));
  }

  public addReply(threadId: number, draft: ReplyDraft, author: Author): ThreadOutcome {
    return this.#runOnce({ author, draft, threadId }, () =>
      this.#addReply(threadId, draft.text, author),
    );
  }

  public setStatus(threadId: number, status: ThreadStatus): ThreadOutcome {
    this.#sql.exec('UPDATE threads SET status = ? WHERE id = ?', status, threadId);

    return this.#readChange(threadId);
  }

  public editComment(address: CommentAddress, text: string, personId: string): ThreadOutcome {
    const refusal = this.#refuseChange(address, personId);

    if (refusal !== undefined) {
      return refusal;
    }

    this.#sql.exec(
      'UPDATE comments SET text = ?, edited_at = ? WHERE id = ?',
      text,
      new Date().toISOString(),
      address.commentId,
    );

    return this.#readChange(address.threadId);
  }

  // The first comment holds what the thread is about, so the thread goes with it.
  public deleteComment(address: CommentAddress, personId: string): DeletionOutcome {
    const refusal = this.#refuseChange(address, personId);

    if (refusal !== undefined) {
      return refusal;
    }

    const { commentId, threadId } = address;

    if (this.#findThread(threadId)?.comments[0]?.id === commentId) {
      this.#sql.exec('DELETE FROM threads WHERE id = ?', threadId);

      return { thread: null };
    }

    this.#sql.exec('DELETE FROM comments WHERE id = ?', commentId);

    return this.#readChange(threadId);
  }

  public deleteThreads(): void {
    this.#sql.exec('DELETE FROM threads');
    this.#sql.exec('DELETE FROM requests');
  }

  public deleteExpiredRequests(): void {
    this.#sql.exec(
      'DELETE FROM requests WHERE created_at <= ?',
      Date.now() - REQUEST_ID_LIFETIME_MS,
    );
  }

  // When the oldest request expires.
  public readNextRequestExpiry(): number | undefined {
    const { oldest } = readFirstRow(
      this.#sql.exec<{ oldest: number | null }>('SELECT min(created_at) AS oldest FROM requests'),
    );

    return oldest === null ? undefined : oldest + REQUEST_ID_LIFETIME_MS;
  }

  // Gives a known request what it already made. A request that failed made nothing, so it runs again.
  #runOnce({ author, draft, threadId }: CommentRequest, run: () => ThreadOutcome): ThreadOutcome {
    if (draft.requestId === undefined) {
      return run();
    }

    const authorId = author.kind === 'ci' ? 'ci' : author.id;
    const bodyHash = createHash('sha256').update(JSON.stringify({ draft, threadId })).digest('hex');

    this.deleteExpiredRequests();

    const [known] = this.#sql.exec<{ body_hash: string; thread_id: number }>(
      'SELECT body_hash, thread_id FROM requests WHERE author_id = ? AND id = ?',
      authorId,
      draft.requestId,
    );

    if (known !== undefined) {
      return known.body_hash === bodyHash
        ? this.#readChange(known.thread_id)
        : { error: 'REQUEST_ID_REUSED' };
    }

    const outcome = run();

    if ('thread' in outcome) {
      this.#sql.exec(
        'INSERT INTO requests (author_id, id, body_hash, thread_id, created_at) VALUES (?, ?, ?, ?, ?)',
        authorId,
        draft.requestId,
        bodyHash,
        outcome.thread.id,
        Date.now(),
      );

      this.#sql.exec(
        `DELETE FROM requests WHERE created_at <
         (SELECT created_at FROM requests ORDER BY created_at DESC LIMIT 1 OFFSET ?)`,
        MAX_REQUEST_IDS - 1,
      );
    }

    return outcome;
  }

  #createThread({ anchor, place, point, text }: ThreadDraft, author: Author): ThreadOutcome {
    const { count } = readFirstRow(
      this.#sql.exec<{ count: number }>('SELECT count(*) AS count FROM threads'),
    );

    if (count >= MAX_THREADS) {
      return { error: 'BOARD_FULL' };
    }

    const { id } = readFirstRow(
      this.#sql.exec<{ id: number }>(
        'INSERT INTO threads (place, x, y, anchor) VALUES (?, ?, ?, ?) RETURNING id',
        place,
        point.x,
        point.y,
        anchor,
      ),
    );

    this.#insertComment(id, text, author);

    return this.#readChange(id);
  }

  #addReply(threadId: number, text: string, author: Author): ThreadOutcome {
    const thread = this.#findThread(threadId);

    if (thread === undefined) {
      return { error: 'UNKNOWN_THREAD' };
    }

    if (thread.comments.length >= MAX_COMMENTS) {
      return { error: 'THREAD_FULL' };
    }

    this.#insertComment(threadId, text, author);

    return this.#readChange(threadId);
  }

  // Answers nothing when the person wrote the comment.
  #refuseChange(address: CommentAddress, personId: string): ThreadFailure | undefined {
    const comment = this.#findThread(address.threadId)?.comments.find(
      ({ id }) => id === address.commentId,
    );

    if (comment === undefined) {
      return { error: 'UNKNOWN_COMMENT' };
    }

    const isOwn = comment.author.kind === 'person' && comment.author.id === personId;

    return isOwn ? undefined : { error: 'FORBIDDEN' };
  }

  #insertComment(threadId: number, text: string, author: Author): void {
    this.#sql.exec(
      'INSERT INTO comments (thread_id, author, text, created_at) VALUES (?, ?, ?, ?)',
      threadId,
      JSON.stringify(author),
      text,
      new Date().toISOString(),
    );
  }

  #readChange(threadId: number): ThreadOutcome {
    const thread = this.#findThread(threadId);

    return thread === undefined ? { error: 'UNKNOWN_THREAD' } : { thread };
  }

  #findThread(id: number): Thread | undefined {
    const [row] = this.#sql.exec<ThreadRow>('SELECT * FROM threads WHERE id = ?', id);

    return row === undefined ? undefined : this.#toThread(row);
  }

  #toThread({ anchor, id, place, status, x, y }: ThreadRow): Thread {
    const rows = this.#sql.exec<CommentRow>(
      'SELECT * FROM comments WHERE thread_id = ? ORDER BY id',
      id,
    );

    const comments = [...rows].map((row) => this.#toComment(row));

    return { anchor, comments, id, place, point: { x, y }, status: THREAD_STATUS.parse(status) };
  }

  #toComment(row: CommentRow): Comment {
    return {
      author: AUTHOR.parse(JSON.parse(row.author)),
      createdAt: row.created_at,
      editedAt: row.edited_at,
      id: row.id,
      text: row.text,
    };
  }
}
