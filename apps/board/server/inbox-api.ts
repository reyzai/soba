import { Hono } from 'hono';

import type { Inbox } from '#server/inbox.ts';
import type { AppEnv } from '#server/middleware.ts';

import { readUnreadItems } from '#server/unread-comments.ts';

const FORBIDDEN = 403;

export const inboxApi = new Hono<AppEnv>();

// The page and the Mac app ask it again and again, so it wakes no board but one from before the Inbox, and that one
// once.
inboxApi.get('/', async (context) => {
  const { BOARDS, STORIES } = context.env;
  const { identity } = context.var;

  if (identity.kind === 'ci') {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  const { formerBoards, items } = await readUnreadItems(STORIES, identity.person.id);

  context.executionCtx.waitUntil(
    Promise.all(formerBoards.map(async (name) => BOARDS.getByName(name).saveCounts())),
  );

  return context.json({ items: [...items] } satisfies Inbox);
});
