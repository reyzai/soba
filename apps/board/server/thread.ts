import { z } from 'zod';

import { AGENT_NAME, MENTION } from '#server/mention.ts';
import { PLACE } from '#server/place.ts';

export const MAX_TEXT_LENGTH = 4000;
export const MAX_ANCHOR_LENGTH = 1024;

// Plain text. The server keeps it as it came and escapes nothing, so a page must show it as text and
// never as HTML.
const TEXT = z.string().max(MAX_TEXT_LENGTH).regex(/\S/u);

const POINT = z.object({ x: z.number(), y: z.number() });

export const THREAD_STATUS = z.enum(['open', 'resolved']);

export type ThreadStatus = z.infer<typeof THREAD_STATUS>;

export const MAX_MENTIONS = 20;

export const COMMENT_DRAFT = z.object({
  mentions: z.array(MENTION).max(MAX_MENTIONS).readonly().optional(),
  text: TEXT,
});

export type CommentDraft = z.infer<typeof COMMENT_DRAFT>;

// The client makes a new one for each comment, and sends the same one when it tries again.
const REQUEST_ID = z.uuid().optional();

export const REPLY_DRAFT = COMMENT_DRAFT.extend({
  // A tool says which agent it is. The page has none. The answer of an agent that this server does not know stays, and
  // has no name.
  agentName: z
    .string()
    .transform((name) => AGENT_NAME.safeParse(name).data)
    .optional(),
  requestId: REQUEST_ID,
});

export type ReplyDraft = z.infer<typeof REPLY_DRAFT>;

export const THREAD_CHANGE = z.object({ status: THREAD_STATUS });

export const THREAD_DRAFT = REPLY_DRAFT.extend({
  // Helps the client to find the element again after its page changed.
  anchor: z.string().max(MAX_ANCHOR_LENGTH).nullable().default(null),
  place: PLACE,
  // In the page's own pixels.
  point: POINT,
});

export type ThreadDraft = z.infer<typeof THREAD_DRAFT>;

// The person as they were when they wrote.
export const AUTHOR = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ci') }),
  z.object({
    // The name that the agent gave. It is as much of a hint as the mark.
    agentName: AGENT_NAME.optional(),
    id: z.string(),
    // A tool wrote the comment with the token of the person. This is a hint and no proof.
    isAgent: z.boolean(),
    kind: z.literal('person'),
    name: z.string(),
    photo: z.string().optional(),
  }),
]);

export type Author = z.infer<typeof AUTHOR>;

const COMMENT = z.object({
  author: AUTHOR,
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  id: z.number(),
  // A comment without one has no such field, as each comment from before the mentions.
  mentions: z.array(MENTION).readonly().optional(),
  text: z.string(),
});

export type Comment = z.infer<typeof COMMENT>;

export const THREAD = z.object({
  anchor: z.string().nullable(),
  // In the order of their creation. The first one opened the thread.
  comments: z.array(COMMENT),
  id: z.number(),
  place: z.string(),
  point: POINT,
  status: THREAD_STATUS,
});

export type Thread = z.infer<typeof THREAD>;

export const THREAD_QUERY = z.object({
  // The `next` of the page before.
  after: z.coerce.number().default(0),
  status: THREAD_STATUS.optional(),
});

export type ThreadQuery = z.infer<typeof THREAD_QUERY>;

export const THREAD_PAGE = z.object({
  // Nothing after the last page.
  next: z.number().nullable(),
  threads: z.array(THREAD),
});

export type ThreadPage = z.infer<typeof THREAD_PAGE>;
