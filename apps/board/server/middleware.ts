import type { HonoRequest, MiddlewareHandler } from 'hono';

import { defineMiddleware } from 'hono/handler';

import type { Board } from '#server/board.ts';
import type { Identity, Person } from '#server/identity.ts';

import { BOARD_NAME } from '#server/board-name.ts';
import { verifyAccessToken } from '#server/identity.ts';
import { toBoardName } from '#server/version-path.ts';

const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const UNSUPPORTED_MEDIA_TYPE = 415;

export interface AppEnv {
  readonly Bindings: Env;
  readonly Variables: {
    board: DurableObjectStub<Board>;
    boardName: string;
    identity: Identity;
    // Set only behind `requirePersonInBrowser`.
    person: Person;
  };
}

/*
 * A browser names the page behind a request in one of these headers or in both, and no page can drop
 * them. A tool sends neither. The holder of a token can send whatever they like, so this tells a
 * tool that says so from a page, and it proves nothing about a person who hides their tool.
 */
export function isFromBrowser(request: HonoRequest): boolean {
  return request.header('origin') !== undefined || request.header('sec-fetch-site') !== undefined;
}

export const authenticate: MiddlewareHandler<AppEnv> = defineMiddleware<AppEnv>(
  async (context, next) => {
    const identity = await verifyAccessToken(context.req.raw);

    if (identity === undefined) {
      return context.json({ error: 'UNAUTHENTICATED' }, UNAUTHORIZED);
    }

    context.set('identity', identity);

    return next();
  },
);

export const selectBoard: MiddlewareHandler<AppEnv> = defineMiddleware<AppEnv>(
  async (context, next) => {
    const boardName = BOARD_NAME.safeParse(toBoardName(context.req.param('board') ?? ''));

    if (!boardName.success) {
      return context.json({ error: 'UNKNOWN_BOARD' }, NOT_FOUND);
    }

    context.set('board', context.env.BOARDS.getByName(boardName.data));
    context.set('boardName', boardName.data);

    return next();
  },
);

/*
 * The hostname of the pages is the same site as the board, so a request of a story carries the
 * cookie of its viewer. The browser names the page that sends a request in these two headers, and
 * no page can change them. A tool sends neither, and it holds a token of its own.
 */
export const refuseOtherPages: MiddlewareHandler<AppEnv> = defineMiddleware<AppEnv>(
  async (context, next) => {
    const origin = context.req.header('origin') ?? context.env.BOARD_ORIGIN;
    const site = context.req.header('sec-fetch-site') ?? 'same-origin';

    if (origin !== context.env.BOARD_ORIGIN || site !== 'same-origin') {
      return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
    }

    return next();
  },
);

/*
 * A browser sends a POST with a plain body to another site without asking it first. It asks before
 * it sends JSON, and before every PUT, which here carries a file. This server then allows nothing.
 */
export const requireJson: MiddlewareHandler<AppEnv> = defineMiddleware<AppEnv>(
  async (context, next) => {
    const { body, method } = context.req.raw;
    const hasBody = body !== null && context.req.header('content-length') !== '0';
    const type = context.req.header('content-type')?.split(';', 1)[0]?.trim().toLowerCase();

    if (method !== 'PUT' && hasBody && type !== 'application/json') {
      return context.json({ error: 'JSON_REQUIRED' }, UNSUPPORTED_MEDIA_TYPE);
    }

    return next();
  },
);

// A page of a story carries the cookie of its viewer, and it can never look like a tool.
export const requirePersonWithTool: MiddlewareHandler<AppEnv> = defineMiddleware<AppEnv>(
  async (context, next) => {
    if (context.var.identity.kind === 'ci' || isFromBrowser(context.req)) {
      return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
    }

    return next();
  },
);

export const requirePersonInBrowser: MiddlewareHandler<AppEnv> = defineMiddleware<AppEnv>(
  async (context, next) => {
    const { identity } = context.var;

    if (identity.kind === 'ci' || !isFromBrowser(context.req)) {
      return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
    }

    context.set('person', identity.person);

    return next();
  },
);
