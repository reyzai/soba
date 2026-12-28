import type { MiddlewareHandler } from 'hono';

import { defineMiddleware } from 'hono/handler';

import type { Board } from '#server/board.ts';
import type { Identity, PublicPerson } from '#server/identity.ts';

import { verifyAccessToken } from '#server/access-token.ts';
import { BOARD_NAME } from '#server/board-name.ts';
import { toBoardName } from '#server/version-path.ts';

const UNAUTHORIZED = 401;
const NOT_FOUND = 404;

export interface AppEnv {
  readonly Bindings: Env;
  readonly Variables: {
    board: DurableObjectStub<Board>;
    boardName: string;
    identity: Identity;
    // Set only behind `requirePersonInBrowser`.
    person: PublicPerson;
  };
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
