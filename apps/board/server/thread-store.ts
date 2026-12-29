import { createHash } from 'node:crypto';
import { z } from 'zod';

import type { InboxReason, UnreadItems } from '#server/inbox.ts';
import type { Mention } from '#server/mention.ts';
import type { Sql, SqlValue } from '#server/sql.ts';
import type {
  Author,
  Comment,
  CommentDraft,
  ReplyDraft,
  Thread,
  ThreadDraft,
  ThreadPage,
  ThreadQuery,
  ThreadStatus,
} from '#server/thread.ts';

import { INBOX_REASON } from '#server/inbox.ts';
import { findPersonMentions, isMentionInText, MENTION } from '#server/mention.ts';
import { toShownText } from '#server/shown-text.ts';
import { readFirstRow } from '#server/sql.ts';
import { AUTHOR, THREAD_STATUS } from '#server/thread.ts';

const MAX_THREADS = 1000;
const MAX_COMMENTS = 100;

const MENTIONS = z.array(MENTION);

// The start of a comment in the Inbox, in whole characters.
const EXCERPT = /^.{0,200}/su;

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
  | 'UNKNOWN_PERSON'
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

interface MentionChange {
  readonly after: readonly Mention[] | undefined;
  readonly before: readonly Mention[];
}

interface ThreadRow extends Record<string, SqlValue> {
  readonly anchor: string | null;
  readonly id: number;
  readonly place: string;
  readonly status: string;
  readonly x: number;
  readonly y: number;
}

interface RequestRow extends Record<string, SqlValue> {
  readonly body_hash: string;
  readonly thread_id: number;
}

interface UnreadRow extends Record<string, SqlValue> {
  readonly author: string;
  readonly comment_id: number;
  readonly created_at: string;
  readonly person_id: string;
  readonly reason: string;
  readonly text: string;
  readonly thread_id: number;
}

interface CommentRow extends Record<string, SqlValue> {
  readonly author: string;
  readonly created_at: string;
  readonly edited_at: string | null;
  readonly id: number;
  readonly mentions: string | null;
  readonly text: string;
}

/*
 * The threads of one board, in the board's own SQLite. A board runs one call at a time, so the
 * calls have one order and no comment has two writers.
 */
export class ThreadStore {
  readonly #ownerId: string | null;
  readonly #sql: Sql;

  public constructor(sql: Sql, ownerId: string | null = null) {
    this.#ownerId = ownerId;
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
      this.#addReply(threadId, draft, author),
    );
  }

  // Whether the request made its comment before.
  public hasRequest({ requestId }: ReplyDraft, author: Author): boolean {
    return requestId !== undefined && this.#findRequest(requestId, author) !== undefined;
  }

  public setStatus(threadId: number, status: ThreadStatus): ThreadOutcome {
    this.#sql.exec('UPDATE threads SET status = ? WHERE id = ?', status, threadId);

    // The owner of the board has nothing left to do for it. A person who is in the thread still gets its answer.
    if (status === 'resolved') {
      this.#sql.exec(
        `DELETE FROM unread_comments WHERE reason = 'comment'
         AND comment_id IN (SELECT id FROM comments WHERE thread_id = ?)`,
        threadId,
      );
    }

    return this.#readChange(threadId);
  }

  public editComment(
    address: CommentAddress,
    draft: CommentDraft,
    personId: string,
  ): ThreadOutcome {
    const refusal = this.#refuseChange(address, personId);

    if (refusal !== undefined) {
      return refusal;
    }

    const before = this.listMentions(address);

    // A page from before the mentions sends only the text.
    const mentions =
      draft.mentions ?? before.filter((mention) => isMentionInText(draft.text, mention));

    this.#sql.exec(
      'UPDATE comments SET text = ?, mentions = ?, edited_at = ? WHERE id = ?',
      draft.text,
      this.#toMentionsJson(mentions),
      new Date().toISOString(),
      address.commentId,
    );

    this.#updateUnreadMentions(address, { after: mentions, before }, personId);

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

  // The mentions that the comment has now.
  public listMentions({ commentId, threadId }: CommentAddress): readonly Mention[] {
    return this.#findComment({ commentId, threadId })?.mentions ?? [];
  }

  // The threads with a comment that concerns the person, and which they did not look at since.
  public listUnreadThreadIds(personId: string): readonly number[] {
    const rows = this.#sql.exec<{ id: number }>(
      `SELECT DISTINCT thread_id AS id FROM unread_comments
       JOIN comments ON comments.id = comment_id WHERE person_id = ?`,
      personId,
    );

    return [...rows].map(({ id }) => id);
  }

  public isUnread(threadId: number, personId: string): boolean {
    return this.listUnreadThreadIds(personId).includes(threadId);
  }

  // The unread threads of each person, from new to old.
  public listUnreadItems(board: string): UnreadItems {
    // The newest comment stands for its thread, but one that calls the person wins over the others.
    const rows = this.#sql.exec<UnreadRow>(
      `SELECT person_id, reason, thread_id, author, text, created_at, comment_id FROM (
         SELECT *, row_number() OVER (
           PARTITION BY person_id, thread_id ORDER BY reason = 'comment', comment_id DESC
         ) AS place
         FROM unread_comments JOIN comments ON comments.id = comment_id
       ) WHERE place = 1 ORDER BY comment_id DESC`,
    );

    const items = Map.groupBy([...rows], ({ person_id: personId }) => personId);

    return Object.fromEntries(
      [...items].map(([personId, own]) => [
        personId,
        own.map((row) => ({
          author: AUTHOR.parse(JSON.parse(row.author)),
          board,
          commentId: row.comment_id,
          createdAt: row.created_at,
          reason: INBOX_REASON.parse(row.reason),
          text: EXCERPT.exec(toShownText(row.text))?.[0] ?? '',
          threadId: row.thread_id,
        })),
      ]),
    );
  }

  // Answers the thread when it was unread.
  public markRead(threadId: number, personId: string): Thread | undefined {
    const wasUnread = this.isUnread(threadId, personId);

    this.#sql.exec(
      `DELETE FROM unread_comments
       WHERE person_id = ? AND comment_id IN (SELECT id FROM comments WHERE thread_id = ?)`,
      personId,
      threadId,
    );

    return wasUnread ? this.#findThread(threadId) : undefined;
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

    const bodyHash = createHash('sha256').update(JSON.stringify({ draft, threadId })).digest('hex');
    const known = this.#findRequest(draft.requestId, author);

    if (known !== undefined) {
      return known.body_hash === bodyHash
        ? this.#readChange(known.thread_id)
        : { error: 'REQUEST_ID_REUSED' };
    }

    const outcome = run();

    if ('thread' in outcome) {
      this.#sql.exec(
        'INSERT INTO requests (author_id, id, body_hash, thread_id, created_at) VALUES (?, ?, ?, ?, ?)',
        this.#toAuthorId(author),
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

  #findRequest(requestId: string, author: Author): RequestRow | undefined {
    this.deleteExpiredRequests();

    const [known] = this.#sql.exec<RequestRow>(
      'SELECT body_hash, thread_id FROM requests WHERE author_id = ? AND id = ?',
      this.#toAuthorId(author),
      requestId,
    );

    return known;
  }

  #toAuthorId(author: Author): string {
    return author.kind === 'ci' ? 'ci' : author.id;
  }

  #createThread(draft: ThreadDraft, author: Author): ThreadOutcome {
    const { count } = readFirstRow(
      this.#sql.exec<{ count: number }>('SELECT count(*) AS count FROM threads'),
    );

    if (count >= MAX_THREADS) {
      return { error: 'BOARD_FULL' };
    }

    const { id } = readFirstRow(
      this.#sql.exec<{ id: number }>(
        'INSERT INTO threads (place, x, y, anchor) VALUES (?, ?, ?, ?) RETURNING id',
        draft.place,
        draft.point.x,
        draft.point.y,
        draft.anchor,
      ),
    );

    this.#insertComment(id, draft, author);

    return this.#readChange(id);
  }

  #addReply(threadId: number, draft: ReplyDraft, author: Author): ThreadOutcome {
    const thread = this.#findThread(threadId);

    if (thread === undefined) {
      return { error: 'UNKNOWN_THREAD' };
    }

    if (thread.comments.length >= MAX_COMMENTS) {
      return { error: 'THREAD_FULL' };
    }

    this.#insertComment(threadId, draft, author);

    return this.#readChange(threadId);
  }

  // Answers nothing when the person wrote the comment.
  #refuseChange(address: CommentAddress, personId: string): ThreadFailure | undefined {
    const comment = this.#findComment(address);

    if (comment === undefined) {
      return { error: 'UNKNOWN_COMMENT' };
    }

    const isOwn = comment.author.kind === 'person' && comment.author.id === personId;

    return isOwn ? undefined : { error: 'FORBIDDEN' };
  }

  #insertComment(threadId: number, draft: CommentDraft, author: Author): void {
    const { id } = readFirstRow(
      this.#sql.exec<{ id: number }>(
        `INSERT INTO comments (thread_id, author, text, mentions, created_at)
         VALUES (?, ?, ?, ?, ?) RETURNING id`,
        threadId,
        JSON.stringify(author),
        draft.text,
        this.#toMentionsJson(draft.mentions),
        new Date().toISOString(),
      ),
    );

    if (author.kind === 'ci') {
      return;
    }

    this.#updateUnreadMentions(
      { commentId: id, threadId },
      { after: draft.mentions, before: [] },
      author.id,
    );

    for (const personId of this.#listWriters(threadId)) {
      if (personId !== author.id) {
        this.#insertUnread(personId, id, 'reply');
      }
    }

    // The answer of an agent calls for its person.
    if (author.agentName !== undefined) {
      this.#insertUnread(author.id, id, 'reply');
    }

    if (this.#ownerId !== null && this.#ownerId !== author.id) {
      this.#insertUnread(this.#ownerId, id, 'comment');
    }
  }

  #toMentionsJson(mentions: readonly Mention[] = []): string | null {
    return mentions.length === 0 ? null : JSON.stringify(mentions);
  }

  // A person whom the comment mentioned before gets no second mark, and nobody gets one from themselves.
  #updateUnreadMentions(
    { commentId, threadId }: CommentAddress,
    { after, before }: MentionChange,
    authorId: string,
  ): void {
    const oldIds = new Set(findPersonMentions(before).map(({ id }) => id));
    const newIds = new Set(findPersonMentions(after).map(({ id }) => id));

    for (const id of oldIds.difference(newIds)) {
      this.#dropMention(id, { commentId, threadId });
    }

    for (const id of newIds.difference(oldIds)) {
      if (id !== authorId) {
        this.#insertUnread(id, commentId, 'mention');
      }
    }
  }

  // The comment can still concern the person for another reason. One that they read stays read.
  #dropMention(personId: string, { commentId, threadId }: CommentAddress): void {
    if (this.#listWriters(threadId).includes(personId)) {
      this.#changeReason(personId, commentId, 'reply');
    } else if (this.#ownerId === personId) {
      this.#changeReason(personId, commentId, 'comment');
    } else {
      this.#sql.exec(
        'DELETE FROM unread_comments WHERE person_id = ? AND comment_id = ?',
        personId,
        commentId,
      );
    }
  }

  #changeReason(personId: string, commentId: number, reason: InboxReason): void {
    this.#sql.exec(
      'UPDATE unread_comments SET reason = ? WHERE person_id = ? AND comment_id = ?',
      reason,
      personId,
      commentId,
    );
  }

  // The people who wrote in the thread. CI has no ID.
  #listWriters(threadId: number): readonly string[] {
    const rows = this.#sql.exec<{ id: string }>(
      `SELECT DISTINCT author ->> '$.id' AS id FROM comments
       WHERE thread_id = ? AND author ->> '$.kind' = 'person'`,
      threadId,
    );

    return [...rows].map(({ id }) => id);
  }

  // A comment concerns a person for one reason. The first one stays, but a mention wins, as when an edit adds one.
  #insertUnread(personId: string, commentId: number, reason: InboxReason): void {
    this.#sql.exec(
      `INSERT INTO unread_comments (person_id, comment_id, reason) VALUES (?, ?, ?)
       ON CONFLICT DO UPDATE SET reason = excluded.reason WHERE excluded.reason = 'mention'`,
      personId,
      commentId,
      reason,
    );
  }

  #readChange(threadId: number): ThreadOutcome {
    const thread = this.#findThread(threadId);

    return thread === undefined ? { error: 'UNKNOWN_THREAD' } : { thread };
  }

  #findComment({ commentId, threadId }: CommentAddress): Comment | undefined {
    return this.#findThread(threadId)?.comments.find(({ id }) => id === commentId);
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
      ...(row.mentions !== null && { mentions: MENTIONS.parse(JSON.parse(row.mentions)) }),
      text: row.text,
    };
  }
}
