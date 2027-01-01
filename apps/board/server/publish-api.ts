import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { AppEnv } from '#server/middleware.ts';

import { canChangeBoard } from '#server/board-permissions.ts';
import { saveNewStates } from '#server/new-states.ts';
import { PROJECT_ERROR_STATUSES } from '#server/project-api.ts';
import { ProjectStore } from '#server/project-store.ts';
import { PUBLICATION } from '#server/publication.ts';
import { isFromBrowser } from '#server/request-guards.ts';
import { versionChangeApi } from '#server/version-change-api.ts';
import { NEW_VERSION } from '#server/version.ts';

const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CONTENT_TOO_LARGE = 413;
const UNPROCESSABLE_CONTENT = 422;
const SERVICE_UNAVAILABLE = 503;

// The Worker holds this body in memory. A file streams to R2, unless its request names no length.
const MAX_MANIFEST_BYTES = 1_048_576;

// Cloudflare holds a static file of a site to the same 25 MiB.
const MAX_FILE_BYTES = 26_214_400;

// R2 ends the message of an error with its code. This one is BadDigest.
const BAD_DIGEST = '(10037)';

// The versions of a board. A person reads what changed in them, and only the publisher of the board writes.
export const publishApi = new Hono<AppEnv>();

publishApi.on(['POST', 'PUT'], '/*', async (context, next) => {
  // The upload client is no browser, so no page can publish in the name of its visitor.
  if (isFromBrowser(context.req) || !canChangeBoard(context.var.identity, context.var.boardName)) {
    return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
  }

  return next();
});

publishApi.route('/versions', versionChangeApi);

publishApi.post(
  '/versions',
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

publishApi.use(
  '/files/:hash',
  bodyLimit({
    maxSize: MAX_FILE_BYTES,
    onError: (context) => context.json({ error: 'FILE_TOO_LARGE' }, CONTENT_TOO_LARGE),
  }),
);

publishApi.put('/files/:hash', async (context) => {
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

publishApi.post('/versions/:version/publish', async (context) => {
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

  const version = context.req.param('version');
  const outcome = await board.publishVersion(version, identity, { commit, title });

  if (outcome === 'unknown-version') {
    return context.json({ error: 'UNKNOWN_VERSION' }, NOT_FOUND);
  }

  if (outcome === 'files-missing') {
    return context.json({ error: 'FILES_MISSING' }, CONFLICT);
  }

  // Somebody can remove the project before the board stands in the list. This then makes it anew.
  await projects.claim(boardName, claim);
  // Nobody waits for the count, and a failure of it leaves the publish as it is.
  context.executionCtx.waitUntil(saveNewStates(context.env, { board: boardName, version }));

  return context.body(null, NO_CONTENT);
});
