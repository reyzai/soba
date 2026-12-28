import type { Context } from 'hono';

import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { Identity } from '#server/identity.ts';
import type { AppEnv } from '#server/middleware.ts';
import type { ThreadError, ThreadFailure, ThreadOutcome } from '#server/thread-store.ts';
import type { Author } from '#server/thread.ts';

import { canUseThreads } from '#server/board-permissions.ts';
import { isFromBrowser, requirePersonInBrowser } from '#server/middleware.ts';
import { readBody } from '#server/read-body.ts';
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
  UNKNOWN_THREAD: NOT_FOUND,
} as const satisfies Record<ThreadError, number>;

type ThreadContext = Context<AppEnv>;

/*
 * The comments of one board, for its page and for tools. A tool is a coding agent with the token of
 * its person, or CI. It reads, replies and resolves. The rest is for a person at the page.
 */
export const threadApi = new Hono<AppEnv>();

function toAuthor(identity: Identity, isAgent: boolean): Author {
  if (identity.kind === 'ci') {
    return { kind: 'ci' };
  }

  // Everyone on the board reads the author, and the email address is for the person alone.
  const { id, name, photo } = identity.person;

  return { id, isAgent, kind: 'person', name, photo };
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
  const draft = await readBody(context, THREAD_DRAFT);

  if (draft === undefined) {
    return answerInvalidInput(context);
  }

  const { board, identity } = context.var;
  const outcome = await board.createThread(draft, toAuthor(identity, false));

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
  const draft = await readBody(context, REPLY_DRAFT);

  if (draft === undefined) {
    return answerInvalidInput(context);
  }

  const { board, identity } = context.var;
  const author = toAuthor(identity, !isFromBrowser(context.req));
  const threadId = Number(context.req.param('thread'));

  return answerOutcome(context, await board.addReply(threadId, draft, author), CREATED);
});

threadApi.patch('/:thread/comments/:comment', requirePersonInBrowser, async (context) => {
  const draft = await readBody(context, COMMENT_DRAFT);

  if (draft === undefined) {
    return answerInvalidInput(context);
  }

  const { board, person } = context.var;
  const { comment, thread } = context.req.param();
  const address = { commentId: Number(comment), threadId: Number(thread) };

  return answerOutcome(context, await board.editComment(address, draft.text, person.id));
});

threadApi.delete('/:thread/comments/:comment', requirePersonInBrowser, async (context) => {
  const { board, person } = context.var;
  const { comment, thread } = context.req.param();
  const address = { commentId: Number(comment), threadId: Number(thread) };

  const outcome = await board.deleteComment(address, person.id);

  return 'error' in outcome ? answerFailure(context, outcome) : context.body(null, NO_CONTENT);
});
