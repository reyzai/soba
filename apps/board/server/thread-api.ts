import type { Context } from 'hono';
import type { z } from 'zod';

import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { Requester } from '#server/identity.ts';
import type { AgentName } from '#server/mention.ts';
import type { GuardEnv } from '#server/request-guards.ts';
import type {
  CommentAddress,
  DeletionOutcome,
  ThreadError,
  ThreadFailure,
  ThreadOutcome,
} from '#server/thread-store.ts';
import type {
  Author,
  CommentDraft,
  ReplyDraft,
  ThreadDraft,
  ThreadPage,
  ThreadQuery,
  ThreadStatus,
} from '#server/thread.ts';

import { canUseThreads } from '#server/board-permissions.ts';
import { hasMentionsInText } from '#server/mention.ts';
import { readBody } from '#server/read-body.ts';
import { isFromBrowser, requirePersonInBrowser } from '#server/request-guards.ts';
import {
  COMMENT_DRAFT,
  REPLY_DRAFT,
  THREAD_CHANGE,
  THREAD_DRAFT,
  THREAD_QUERY,
} from '#server/thread.ts';

const OK = 200;
const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CONTENT_TOO_LARGE = 413;
const UNPROCESSABLE_CONTENT = 422;

// The longest text, place and anchor fit in, with each character escaped.
const MAX_BODY_BYTES = 65_536;

const ERROR_STATUSES = {
  BOARD_FULL: CONFLICT,
  FORBIDDEN,
  REQUEST_ID_REUSED: UNPROCESSABLE_CONTENT,
  THREAD_FULL: CONFLICT,
  UNKNOWN_BOARD: NOT_FOUND,
  UNKNOWN_COMMENT: NOT_FOUND,
  UNKNOWN_PERSON: UNPROCESSABLE_CONTENT,
  UNKNOWN_THREAD: NOT_FOUND,
} as const satisfies Record<ThreadError, number>;

type Answer<Value> = Promise<Value> | Value;

// The board that keeps the comments. A board of a server is behind a network, and one on a computer is not.
export interface ThreadBoard {
  readonly addReply: (threadId: number, draft: ReplyDraft, author: Author) => Answer<ThreadOutcome>;
  readonly createThread: (draft: ThreadDraft, author: Author) => Answer<ThreadOutcome>;
  readonly deleteComment: (address: CommentAddress, personId: string) => Answer<DeletionOutcome>;
  readonly editComment: (
    address: CommentAddress,
    draft: CommentDraft,
    personId: string,
  ) => Answer<ThreadOutcome>;
  readonly listThreads: (query: ThreadQuery) => Answer<ThreadPage>;
  readonly markRead: (threadId: number, personId: string) => Answer<void>;
  readonly setThreadStatus: (threadId: number, status: ThreadStatus) => Answer<ThreadOutcome>;
}

export interface ThreadEnv {
  readonly Bindings: GuardEnv['Bindings'];
  readonly Variables: GuardEnv['Variables'] & { board: ThreadBoard; boardName: string };
}

type ThreadContext = Context<ThreadEnv>;

/*
 * The comments of one board, for its page and for tools. A tool is a coding agent with the token of
 * its person, or CI. It reads, replies and resolves. The rest is for a person at the page.
 */
export const threadApi = new Hono<ThreadEnv>();

// The name counts only for a tool, so no page can name an agent.
function toAuthor(identity: Requester, tool?: { readonly name: AgentName | undefined }): Author {
  if (identity.kind === 'ci') {
    return { kind: 'ci' };
  }

  const { id, name, photo } = identity.person;

  return {
    ...(tool?.name !== undefined && { agentName: tool.name }),
    id,
    isAgent: tool !== undefined,
    kind: 'person',
    name,
    photo,
  };
}

function answerInvalidInput(context: ThreadContext): Response {
  return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
}

function answerFailure(context: ThreadContext, { error }: ThreadFailure): Response {
  return context.json({ error }, ERROR_STATUSES[error]);
}

function answerOutcome(
  context: ThreadContext,
  outcome: ThreadOutcome,
  status: typeof CREATED | typeof OK = OK,
): Response {
  return 'error' in outcome
    ? answerFailure(context, outcome)
    : context.json({ thread: outcome.thread }, status);
}

// Undefined for a body that is no draft, and for a mention of a name that is not at its place in the text.
async function readDraft<Draft extends CommentDraft>(
  context: ThreadContext,
  schema: z.ZodType<Draft>,
): Promise<Draft | undefined> {
  const draft = await readBody(context, schema);

  return draft !== undefined && hasMentionsInText(draft.text, draft.mentions) ? draft : undefined;
}

threadApi.use(async (context, next) => {
  const { boardName, identity } = context.var;

  if (!canUseThreads(identity, boardName)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  return next();
});

threadApi.use(
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (context) => context.json({ error: 'BODY_TOO_LARGE' }, CONTENT_TOO_LARGE),
  }),
);

threadApi.get('/', async (context) => {
  const query = THREAD_QUERY.safeParse(context.req.query());

  if (!query.success) {
    return answerInvalidInput(context);
  }

  return context.json(await context.var.board.listThreads(query.data));
});

threadApi.post('/', requirePersonInBrowser, async (context) => {
  const draft = await readDraft(context, THREAD_DRAFT);

  if (draft === undefined) {
    return answerInvalidInput(context);
  }

  const { board, identity } = context.var;
  const outcome = await board.createThread(draft, toAuthor(identity));

  return answerOutcome(context, outcome, CREATED);
});

threadApi.patch('/:thread', async (context) => {
  const change = await readBody(context, THREAD_CHANGE);

  if (change === undefined) {
    return answerInvalidInput(context);
  }

  // A tool says that the work is done. Only a person says that it is not.
  if (change.status === 'open' && !isFromBrowser(context.req)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  const threadId = Number(context.req.param('thread'));

  return answerOutcome(context, await context.var.board.setThreadStatus(threadId, change.status));
});

threadApi.post('/:thread/comments', async (context) => {
  const draft = await readDraft(context, REPLY_DRAFT);

  if (draft === undefined) {
    return answerInvalidInput(context);
  }

  const isTool = !isFromBrowser(context.req);

  // The mention of an agent starts a run, so only a person at the page makes one.
  if (isTool && draft.mentions !== undefined) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  const { board, identity } = context.var;
  const author = toAuthor(identity, isTool ? { name: draft.agentName } : undefined);
  const threadId = Number(context.req.param('thread'));

  return answerOutcome(context, await board.addReply(threadId, draft, author), CREATED);
});

// The person looked at the thread, so no comment in it waits for them.
threadApi.post('/:thread/read', requirePersonInBrowser, async (context) => {
  const { board, person } = context.var;

  await board.markRead(Number(context.req.param('thread')), person.id);

  return context.body(null, NO_CONTENT);
});

threadApi.patch('/:thread/comments/:comment', requirePersonInBrowser, async (context) => {
  const draft = await readDraft(context, COMMENT_DRAFT);

  if (draft === undefined) {
    return answerInvalidInput(context);
  }

  const { board, person } = context.var;
  const { comment, thread } = context.req.param();
  const address = { commentId: Number(comment), threadId: Number(thread) };

  return answerOutcome(context, await board.editComment(address, draft, person.id));
});

threadApi.delete('/:thread/comments/:comment', requirePersonInBrowser, async (context) => {
  const { board, person } = context.var;
  const { comment, thread } = context.req.param();
  const address = { commentId: Number(comment), threadId: Number(thread) };

  const outcome = await board.deleteComment(address, person.id);

  return 'error' in outcome ? answerFailure(context, outcome) : context.body(null, NO_CONTENT);
});
