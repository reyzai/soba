import { Hono } from 'hono';
import { except } from 'hono/combine';
import { secureHeaders } from 'hono/secure-headers';

import type { Account } from '#server/account.ts';
import type { AppEnv } from '#server/middleware.ts';

import { boardListApi } from '#server/board-list-api.ts';
import { canChangeBoard } from '#server/board-permissions.ts';
import { clientApp } from '#server/client-app.ts';
import { inboxApi } from '#server/inbox-api.ts';
import { authenticate, selectBoard } from '#server/middleware.ts';
import { pageUseApi } from '#server/page-use-api.ts';
import { peopleApi } from '#server/people-api.ts';
import { PROJECT_ERROR_STATUSES, projectApi } from '#server/project-api.ts';
import { ProjectStore } from '#server/project-store.ts';
import { PROJECT_CLAIM } from '#server/project.ts';
import { publishApi } from '#server/publish-api.ts';
import { refuseOtherPages, requireJson } from '#server/request-guards.ts';
import { serverApi } from '#server/server-api.ts';
import { textEditApi } from '#server/text-edit-api.ts';
import { threadApi } from '#server/thread-api.ts';

const OK = 200;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const UPGRADE_REQUIRED = 426;

export const boardApp = new Hono<AppEnv>();

boardApp.use(
  // The answer of a socket comes from the board as it is, and nobody can add a header to it.
  except(
    ['/api/boards/:board/socket', '/api/boards/:board/text-edits/socket'],
    secureHeaders({
      contentSecurityPolicy: { frameAncestors: ["'none'"] },
      strictTransportSecurity: 'max-age=31536000; includeSubDomains',
      xFrameOptions: 'DENY',
    }),
  ),
);

boardApp.use(authenticate);
// In front of every route of the API and of the socket, so a new route needs no check of its own.
boardApp.use('/api/*', refuseOtherPages, requireJson);

// The room and the comments show a person to the others. This answer goes to that person alone.
boardApp.get('/api/account', (context) => {
  const { identity } = context.var;

  if (identity.kind === 'ci') {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  const { email, name } = identity.person;

  const account: Account = {
    email,
    expiresAt: new Date(identity.expiresAt).toISOString(),
    name,
  };

  return context.json(account, OK, { 'cache-control': 'no-store' });
});

boardApp.route('/api/boards', boardListApi);
boardApp.route('/api/inbox', inboxApi);
boardApp.route('/api/projects', projectApi);
boardApp.route('/api/server', serverApi);

boardApp.use('/api/boards/:board/*', selectBoard);

boardApp.get('/api/boards/:board/socket', async (context) => {
  const { board, identity } = context.var;

  if (context.req.header('upgrade') !== 'websocket') {
    return context.json({ error: 'UPGRADE_REQUIRED' }, UPGRADE_REQUIRED);
  }

  // Every browser names the origin of a socket, and only a page opens one.
  if (identity.kind === 'ci' || context.req.header('origin') === undefined) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  // The board verifies the token of the request again, so no address and no log holds the person.
  return board.fetch(context.req.raw);
});

boardApp.delete('/api/boards/:board', async (context) => {
  const { board, boardName, identity } = context.var;

  if (!canChangeBoard(identity, boardName)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  // A live board belongs to its person, whatever the repository says.
  if (identity.kind === 'ci') {
    // A CI from before the projects sends no body.
    const claim = PROJECT_CLAIM.safeParse(await context.req.json().catch(() => ({})));

    if (!claim.success) {
      return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
    }

    const refusal = await new ProjectStore(context.env).findDeletionRefusal(boardName, claim.data);

    if (refusal !== null) {
      return context.json({ error: refusal }, PROJECT_ERROR_STATUSES[refusal]);
    }
  }

  await board.delete();

  return context.body(null, NO_CONTENT);
});

boardApp.route('/api/boards/:board/page-uses', pageUseApi);
boardApp.route('/api/boards/:board/people', peopleApi);
boardApp.route('/api/boards/:board/text-edits', textEditApi);
boardApp.route('/api/boards/:board/threads', threadApi);

boardApp.route('/api/boards/:board', publishApi);
boardApp.route('/', clientApp);
