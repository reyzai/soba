import type { Context } from 'hono';

import { PROJECT_ID } from '@soba/config';
import { Hono } from 'hono';
import { z } from 'zod';

import type { AppEnv } from '#server/middleware.ts';
import type { ProjectError } from '#server/project-store.ts';
import type { ProjectAvailability, ProjectList } from '#server/project.ts';

import { ProjectStore } from '#server/project-store.ts';
import { REPOSITORY } from '#server/project.ts';
import { readBody } from '#server/read-body.ts';
import { requirePersonInBrowser, requirePersonWithTool } from '#server/request-guards.ts';

const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const CONFLICT = 409;

// A board from before the counts has none until somebody uses it. The list wakes such a board once, and one
// request may wake only so many.
const MAX_WOKEN_BOARDS = 40;

const LINK = z.object({ repository: REPOSITORY });

export const PROJECT_ERROR_STATUSES = {
  NO_DEFAULT_PROJECT: CONFLICT,
  OTHER_REPOSITORY: CONFLICT,
  PROJECT_HAS_BOARDS: CONFLICT,
  PROJECT_REQUIRED: BAD_REQUEST,
  REPOSITORY_REQUIRED: BAD_REQUEST,
  TOO_MANY_REPOSITORIES: CONFLICT,
  UNKNOWN_PROJECT: NOT_FOUND,
  WRONG_PROJECT: CONFLICT,
} as const satisfies Record<ProjectError, number>;

export const projectApi = new Hono<AppEnv>();

// Null for a text that no project can have as its ID.
function readProjectId(context: Context<AppEnv>): string | null {
  return PROJECT_ID.safeParse(context.req.param('project')).data ?? null;
}

function answerChange(context: Context<AppEnv>, error: ProjectError | null): Response {
  return error === null
    ? context.body(null, NO_CONTENT)
    : context.json({ error }, PROJECT_ERROR_STATUSES[error]);
}

projectApi.get('/', async (context) => {
  const { BOARDS } = context.env;
  const { identity } = context.var;
  const personId = identity.kind === 'person' ? identity.person.id : null;
  const { uncountedBoards, ...list } = await new ProjectStore(context.env).list(personId);

  context.executionCtx.waitUntil(
    Promise.all(
      uncountedBoards
        .slice(0, MAX_WOKEN_BOARDS)
        .map(async ({ name }) => BOARDS.getByName(name).saveCounts()),
    ),
  );

  return context.json(list satisfies ProjectList);
});

// The page asks it before a person sets up a new project.
projectApi.get('/:project/availability', requirePersonInBrowser, async (context) => {
  const id = readProjectId(context);

  if (id === null) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  const refusal = await new ProjectStore(context.env).findNewProjectRefusal(id);

  return context.json({ refusal } satisfies ProjectAvailability);
});

projectApi.delete('/:project', requirePersonInBrowser, async (context) => {
  const id = readProjectId(context);

  return answerChange(
    context,
    id === null ? 'UNKNOWN_PROJECT' : await new ProjectStore(context.env).remove(id),
  );
});

// A service token is refused, or the CI of any repository could link itself.
projectApi.post('/:project/repositories', requirePersonWithTool, async (context) => {
  const id = readProjectId(context);
  const link = await readBody(context, LINK);

  if (link === undefined) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  const outcome =
    id === null ? 'UNKNOWN_PROJECT' : await new ProjectStore(context.env).link(id, link.repository);

  if (outcome === 'linked' || outcome === 'linked-already') {
    return context.body(null, outcome === 'linked' ? CREATED : NO_CONTENT);
  }

  return answerChange(context, outcome);
});
