import { z } from 'zod';

import { AUTHOR } from '#server/thread.ts';

// Why a comment concerns a person: it names them, it answers a thread in which they wrote, or it stands on their
// own live board.
export const INBOX_REASON = z.enum(['mention', 'reply', 'comment']);

export type InboxReason = z.infer<typeof INBOX_REASON>;

// A thread that a person did not look at yet, with its newest comment for them.
export const INBOX_ITEM = z.object({
  author: AUTHOR,
  board: z.string(),
  commentId: z.number(),
  createdAt: z.iso.datetime(),
  reason: INBOX_REASON,
  // The start of the comment, in one line.
  text: z.string(),
  threadId: z.number(),
});

export type InboxItem = z.infer<typeof INBOX_ITEM>;

// From new to old.
export const INBOX = z.object({ items: z.array(INBOX_ITEM) });

export type Inbox = z.infer<typeof INBOX>;

// By the ID of the person. Nobody is in it without an unread thread.
export type UnreadItems = Readonly<Record<string, readonly InboxItem[]>>;
