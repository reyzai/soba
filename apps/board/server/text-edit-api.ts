import type { Context } from 'hono';

import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { PublicPerson } from '#server/identity.ts';
import type { AppEnv } from '#server/middleware.ts';
import type { TextEditError, TextEditOutcome } from '#server/text-edit-store.ts';
import type { Editor } from '#server/text-edit.ts';

import { isOwnLiveBoard } from '#server/live-board.ts';
import { ProjectStore } from '#server/project-store.ts';
import { readBody } from '#server/read-body.ts';
import { requirePersonInBrowser, requirePersonWithTool } from '#server/request-guards.ts';
import {
  MAX_TEXT_BODY_BYTES,
  PUBLISH_REQUEST,
  PULL_REQUEST_REPORT,
  TEXT_DRAFT,
} from '#server/text-edit.ts';

const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CONTENT_TOO_LARGE = 413;
const UNPROCESSABLE_CONTENT = 422;
const UPGRADE_REQUIRED = 426;

const ERROR_STATUSES = {
  BOARD_FULL: CONFLICT,
  INVALID_TEXT: UNPROCESSABLE_CONTENT,
  LOCK_LOST: CONFLICT,
  UNKNOWN_BOARD: NOT_FOUND,
  UNKNOWN_EDIT: NOT_FOUND,
  UNKNOWN_TEXT: NOT_FOUND,
} as const satisfies Record<TextEditError, number>;

/*
 * The new texts of one board. Only a person at the page of the board writes, publishes or drops one. The
 * commands that bring them into the code read them, and report what they did with each one.
 */
export const textEditApi = new Hono<AppEnv>();

function toEditor({ id, name, photo }: PublicPerson): Editor {
  return photo === undefined ? { id, name } : { id, name, photo };
}

function answerOutcome(context: Context<AppEnv>, outcome: TextEditOutcome): Response {
  return 'error' in outcome
    ? context.json({ error: outcome.error }, ERROR_STATUSES[outcome.error])
    : context.json({ edits: outcome.edits });
}

textEditApi.use(
  bodyLimit({
    maxSize: MAX_TEXT_BODY_BYTES,
    onError: (context) => context.json({ error: 'BODY_TOO_LARGE' }, CONTENT_TOO_LARGE),
  }),
);

textEditApi.get('/', requirePersonWithTool, async (context) =>
  context.json({ edits: await context.var.board.listTexts() }),
);

// A running share hears of each new text here, and tells what it did with it. It writes into the files of the owner of the
// board, so nobody else opens it.
textEditApi.get('/socket', requirePersonWithTool, async (context) => {
  const { board, boardName, identity } = context.var;

  if (context.req.header('upgrade') !== 'websocket') {
    return context.json({ error: 'UPGRADE_REQUIRED' }, UPGRADE_REQUIRED);
  }

  if (identity.kind === 'ci' || !isOwnLiveBoard(identity.person.id, boardName)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  return board.fetch(context.req.raw);
});

textEditApi.post('/pull-request', requirePersonWithTool, async (context) => {
  const report = await readBody(context, PULL_REQUEST_REPORT);

  if (report === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  return answerOutcome(context, await context.var.board.takeReport(report));
});

textEditApi.post('/', requirePersonInBrowser, async (context) => {
  const draft = await readBody(context, TEXT_DRAFT);

  if (draft === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  const { board, person } = context.var;

  return answerOutcome(context, await board.saveTexts(draft, toEditor(person)));
});

// The pull request takes its texts from the board of the default branch alone, so a text of another board would wait for ever.
textEditApi.post('/publish', requirePersonInBrowser, async (context) => {
  const { board, boardName, person } = context.var;

  if (boardName !== (await new ProjectStore(context.env).findBaselineBoard(boardName))) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  const request = await readBody(context, PUBLISH_REQUEST);

  if (request === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  return answerOutcome(context, await board.publishTexts(request.ids, toEditor(person)));
});

textEditApi.delete('/:edit', requirePersonInBrowser, async (context) => {
  const { board, person } = context.var;
  const id = Number(context.req.param('edit'));

  return answerOutcome(context, await board.dropText(id, toEditor(person)));
});
