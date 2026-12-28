import { CONFIG_FILE } from '@soba/config';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { except } from 'hono/combine';
import { secureHeaders } from 'hono/secure-headers';

import type { Account } from '#server/account.ts';
import type { Baseline } from '#server/baseline.ts';
import type { AppEnv } from '#server/middleware.ts';

import packageJson from '#package.json' with { type: 'json' };
import { readBoardConfig } from '#server/board-config.ts';
import { listBoards } from '#server/board-list.ts';
import { canDelete, canPublish } from '#server/board-permissions.ts';
import { addConfigToPage } from '#server/config-page.ts';
import { findServerName, readClientFile, readConfig } from '#server/deployed-config.ts';
import { isLiveBoard } from '#server/live-board.ts';
import {
  authenticate,
  isFromBrowser,
  refuseOtherPages,
  requireJson,
  selectBoard,
} from '#server/middleware.ts';
import { PROJECT_ERROR_STATUSES, projectApi } from '#server/project-api.ts';
import { ProjectStore } from '#server/project-store.ts';
import { PROJECT_CLAIM } from '#server/project.ts';
import { PUBLICATION } from '#server/publication.ts';
import { textEditApi } from '#server/text-edit-api.ts';
import { threadApi } from '#server/thread-api.ts';
import { NEW_VERSION } from '#server/version.ts';

const OK = 200;
const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CONTENT_TOO_LARGE = 413;
const UNPROCESSABLE_CONTENT = 422;
const UPGRADE_REQUIRED = 426;
const SERVICE_UNAVAILABLE = 503;

// The Worker holds this body in memory. A file streams to R2, unless its request names no length.
const MAX_MANIFEST_BYTES = 1_048_576;

// Cloudflare holds a static file of a site to the same 25 MiB.
const MAX_FILE_BYTES = 26_214_400;

// R2 ends the message of an error with its code. This one is BadDigest.
const BAD_DIGEST = '(10037)';

// The oldest Mac app that can show the board. Each older one asks for an update. Raise it with a change of the
// events or the attributes between the page and the app that an older app does not know.
const LOWEST_APP_VERSION = '0.1.0';

export const boardApp = new Hono<AppEnv>();

boardApp.use(
  // The answer of the socket comes from the board as it is, and nobody can add a header to it.
  except(
    '/api/boards/:board/socket',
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

// The Mac app asks it after the sign-in, and takes a server without this answer for another website. So
// each server keeps the name. A command asks it for the default project, whose boards have no ID in their
// names. A server from before the projects has no such field.
boardApp.get('/api/server', async (context) => {
  const [config, defaultProject] = await Promise.all([
    readConfig(context.env),
    new ProjectStore(context.env).readDefaultId(),
  ]);

  return context.json({
    defaultProject,
    lowestAppVersion: LOWEST_APP_VERSION,
    name: findServerName(config, context.env),
    version: packageJson.version,
  });
});

boardApp.get('/api/boards', async (context) => {
  const { BOARDS, STORIES } = context.env;
  const boards = await listBoards(STORIES);

  // An entry without a version is of the time before a live board kept its last use. Nobody publishes
  // to such a board again, so each list wakes it until it goes.
  const formerBoards = boards.filter(({ name, version }) => isLiveBoard(name) && version === null);

  context.executionCtx.waitUntil(
    Promise.all(formerBoards.map(async ({ name }) => BOARDS.getByName(name).startRetention())),
  );

  return context.json({ boards });
});

boardApp.route('/api/projects', projectApi);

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

  if (!canDelete(identity, boardName)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  // A CI from before the projects sends no body.
  const claim = PROJECT_CLAIM.safeParse(await context.req.json().catch(() => ({})));

  if (!claim.success) {
    return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
  }

  const refusal = await new ProjectStore(context.env).findDeletionRefusal(boardName, claim.data);

  if (refusal !== null) {
    return context.json({ error: refusal }, PROJECT_ERROR_STATUSES[refusal]);
  }

  await board.delete();

  return context.body(null, NO_CONTENT);
});

boardApp.route('/api/boards/:board/text-edits', textEditApi);
boardApp.route('/api/boards/:board/threads', threadApi);

// The main board has no other board to compare with, so it compares with what it showed before.
boardApp.get('/api/boards/:board/versions/:version/baseline', async (context) => {
  const { board, boardName } = context.var;
  const versionId = context.req.param('version');

  if (!(await board.hasVersion(versionId))) {
    return context.json({ error: 'UNKNOWN_VERSION' }, NOT_FOUND);
  }

  const baselineBoard = await new ProjectStore(context.env).findBaselineBoard(boardName);

  const version =
    boardName === baselineBoard
      ? await board.findPreviousVersion(versionId)
      : await context.env.BOARDS.getByName(baselineBoard).readCurrentVersion();

  const baseline: Baseline | null =
    version === undefined ? null : { board: baselineBoard, version };

  return context.json({ baseline });
});

boardApp.on(['POST', 'PUT'], '/api/boards/:board/*', async (context, next) => {
  // The upload client is no browser, so no page can publish in the name of its visitor.
  if (isFromBrowser(context.req) || !canPublish(context.var.identity, context.var.boardName)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  return next();
});

boardApp.post(
  '/api/boards/:board/versions',
  bodyLimit({
    maxSize: MAX_MANIFEST_BYTES,
    onError: (context) => context.json({ error: 'MANIFEST_TOO_LARGE' }, CONTENT_TOO_LARGE),
  }),
  async (context) => {
    const version = NEW_VERSION.safeParse(await context.req.json().catch(() => undefined));

    if (!version.success) {
      return context.json({ error: 'INVALID_MANIFEST' }, BAD_REQUEST);
    }

    const { board, boardName } = context.var;
    const { files, ...claim } = version.data;
    const refusal = await new ProjectStore(context.env).findRefusal(boardName, claim);

    if (refusal !== null) {
      return context.json({ error: refusal }, PROJECT_ERROR_STATUSES[refusal]);
    }

    return context.json(await board.createVersion({ files }), CREATED);
  },
);

boardApp.use(
  '/api/boards/:board/files/:hash',
  bodyLimit({
    maxSize: MAX_FILE_BYTES,
    onError: (context) => context.json({ error: 'FILE_TOO_LARGE' }, CONTENT_TOO_LARGE),
  }),
);

boardApp.put('/api/boards/:board/files/:hash', async (context) => {
  const hash = context.req.param('hash');
  const upload = await context.var.board.startUpload(hash);

  if (upload === undefined) {
    return context.json({ error: 'UNKNOWN_FILE' }, NOT_FOUND);
  }

  try {
    await context.env.STORIES.put(upload.key, context.req.raw.body, { sha256: hash });
  } catch (error) {
    if (error instanceof Error && error.message.endsWith(BAD_DIGEST)) {
      return context.json({ error: 'HASH_MISMATCH' }, UNPROCESSABLE_CONTENT);
    }

    throw error;
  }

  const outcome = await context.var.board.completeUpload(hash, upload.generation);

  if (outcome === 'unknown-file') {
    return context.json({ error: 'UNKNOWN_FILE' }, NOT_FOUND);
  }

  // A clean-up ran during the upload. The client sends the file again.
  if (outcome === 'interrupted') {
    return context.json({ error: 'UPLOAD_INTERRUPTED' }, SERVICE_UNAVAILABLE);
  }

  return context.body(null, NO_CONTENT);
});

boardApp.post('/api/boards/:board/versions/:version/publish', async (context) => {
  const { board, boardName, identity } = context.var;
  // A client with nothing to tell can send no body.
  const publication = PUBLICATION.safeParse(await context.req.json().catch(() => ({})));

  if (!publication.success) {
    return context.json({ error: 'INVALID_PUBLICATION' }, BAD_REQUEST);
  }

  const { commit, title, ...claim } = publication.data;
  const projects = new ProjectStore(context.env);
  const refusal = await projects.claim(boardName, claim);

  if (refusal !== null) {
    return context.json({ error: refusal }, PROJECT_ERROR_STATUSES[refusal]);
  }

  const outcome = await board.publishVersion(context.req.param('version'), identity, {
    commit,
    title,
  });

  if (outcome === 'unknown-version') {
    return context.json({ error: 'UNKNOWN_VERSION' }, NOT_FOUND);
  }

  if (outcome === 'files-missing') {
    return context.json({ error: 'FILES_MISSING' }, CONFLICT);
  }

  // Somebody can remove the project before the board stands in the list. This then makes it anew.
  await projects.claim(boardName, claim);

  return context.body(null, NO_CONTENT);
});

// The client is the same for each team and each project, so the page gets the settings here. The browser asks for the page
// each time, because the tag of the file does not change with the settings.
boardApp.get('/', async ({ env, html, req }) => {
  const [page, config] = await Promise.all([
    readClientFile(env, '/'),
    readBoardConfig(env, new URL(req.url)),
  ]);

  return html(addConfigToPage(page, config), OK, { 'cache-control': 'no-cache' });
});

// The file as a whole is for the Worker. The page has the part that the board shows.
boardApp.get(`/${CONFIG_FILE}`, async (context) => context.notFound());

boardApp.get('*', async (context) => {
  const asset = await context.env.CLIENT.fetch(context.req.raw);

  // The headers of a fetched response are read-only. A new response takes the security headers.
  return new Response(asset.body, asset);
});
