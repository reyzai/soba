import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { Baseline } from '#server/baseline.ts';
import type { AppEnv } from '#server/middleware.ts';

import { ProjectStore } from '#server/project-store.ts';
import { readBody } from '#server/read-body.ts';
import { NEW_COMPARISON, NEW_LOOKS, SCOPE_STARTS } from '#server/version-changes.ts';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const CONTENT_TOO_LARGE = 413;

// A row of the database holds up to 2 MB. This is room for some ten thousand states.
const MAX_BODY_BYTES = 1_900_000;

// What changed between two versions of a board. The board lets only its publisher write.
export const versionChangeApi = new Hono<AppEnv>();

versionChangeApi.use('/:version/*', async (context, next) => {
  const { board } = context.var;

  if (!(await board.hasVersion(context.req.param('version')))) {
    return context.json({ error: 'UNKNOWN_VERSION' }, NOT_FOUND);
  }

  return next();
});

// The main board has no other board to compare with, so it compares with what it showed before.
versionChangeApi.get('/:version/baseline', async (context) => {
  const { board, boardName } = context.var;
  const baselineBoard = await new ProjectStore(context.env).findBaselineBoard(boardName);

  const version =
    boardName === baselineBoard
      ? await board.findPreviousVersion(context.req.param('version'))
      : await context.env.BOARDS.getByName(baselineBoard).readCurrentVersion();

  const baseline: Baseline | null =
    version === undefined ? null : { board: baselineBoard, version };

  return context.json({ baseline });
});

versionChangeApi.get('/:version/starts', async (context) =>
  context.json({ starts: await context.var.board.listStarts(context.req.param('version')) }),
);

versionChangeApi.get('/:version/changes', async (context) => {
  const before = context.req.query('since') ?? '';

  return context.json(await context.var.board.readChanges(before, context.req.param('version')));
});

const limitBody = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (context) => context.json({ error: 'CONTENT_TOO_LARGE' }, CONTENT_TOO_LARGE),
});

versionChangeApi.use('/:version/comparison', limitBody);
versionChangeApi.use('/:version/looks', limitBody);

versionChangeApi.put('/:version/comparison', async (context) => {
  const body = await readBody(context, NEW_COMPARISON);

  if (body === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  await context.var.board.saveComparison(context.req.param('version'), body);

  return context.body(null, NO_CONTENT);
});

versionChangeApi.put('/:version/looks', async (context) => {
  const body = await readBody(context, NEW_LOOKS);

  if (body === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  await context.var.board.saveLooks(context.req.param('version'), body.looks);

  return context.body(null, NO_CONTENT);
});

versionChangeApi.put('/:version/starts', async (context) => {
  const body = await readBody(context, SCOPE_STARTS);

  if (body === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  const isSaved = await context.var.board.saveStarts(context.req.param('version'), body.starts);

  return isSaved
    ? context.body(null, NO_CONTENT)
    : context.json({ error: 'UNKNOWN_VERSION' }, NOT_FOUND);
});
