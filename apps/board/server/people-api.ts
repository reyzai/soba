import { Hono } from 'hono';

import type { AppEnv } from '#server/middleware.ts';
import type { PeopleList } from '#server/project-people.ts';

import { deletePeople, listPeople } from '#server/project-people.ts';
import { requirePersonInBrowser } from '#server/request-guards.ts';

export const peopleApi = new Hono<AppEnv>();

// The people whom a comment on the board can mention. Only the page shows them, so no tool gets them.
peopleApi.get('/', requirePersonInBrowser, async (context) => {
  const { STORIES } = context.env;
  const { expiredKeys, people } = await listPeople(STORIES, context.var.boardName);

  context.executionCtx.waitUntil(deletePeople(STORIES, expiredKeys));

  return context.json({ people: [...people] } satisfies PeopleList);
});
