import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { AppEnv } from '#server/middleware.ts';

import { SEEN_PAGES } from '#server/page-uses.ts';
import { readBody } from '#server/read-body.ts';
import { requirePersonInBrowser } from '#server/request-guards.ts';
import { readStateIds } from '#server/state-ids.ts';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const CONTENT_TOO_LARGE = 413;

const MAX_BODY_BYTES = 4_194_304;

// The boards of the people tell here what the pages used, and the publisher reads it for the next comparison.
export const pageUseApi = new Hono<AppEnv>();

pageUseApi.get('/', async (context) => {
  const after = Number(context.req.query('after') ?? 0);

  return Number.isSafeInteger(after)
    ? context.json(await context.var.board.listPageUses(after))
    : context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
});

pageUseApi.post(
  '/',
  requirePersonInBrowser,
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (context) => context.json({ error: 'CONTENT_TOO_LARGE' }, CONTENT_TOO_LARGE),
  }),
  async (context) => {
    const body = await readBody(context, SEEN_PAGES);

    if (body === undefined) {
      return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
    }

    const { boardName: board } = context.var;
    const versions = [...new Set(body.pages.map(({ build }) => build))];

    // A person can send any ID, and one that the version does not have would stay in the database.
    const states = new Map(
      await Promise.all(
        versions.map(
          async (version) =>
            [version, await readStateIds(context.env, { board, version })] as const,
        ),
      ),
    );

    await context.var.board.savePageUses(
      body.pages.filter(({ build, id }) => states.get(build)?.has(id) === true),
    );

    return context.body(null, NO_CONTENT);
  },
);
