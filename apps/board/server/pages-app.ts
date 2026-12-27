import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { getMimeType } from 'hono/utils/mime';

import type { AppEnv } from '#server/middleware.ts';

import { authenticate, selectBoard } from '#server/middleware.ts';

const NOT_FOUND = 404;

/*
 * The hostname of the pages. An uploaded file runs with the rights of its origin, so this one serves
 * nothing but uploaded files. It also serves none at its root: a service worker from there would
 * answer for the pages of every board.
 */
export const pagesApp = new Hono<AppEnv>();

pagesApp.use(
  secureHeaders({
    contentSecurityPolicy: { frameAncestors: [env.BOARD_ORIGIN] },
    // Without this header the pages share the process of the board, as the two are one site.
    originAgentCluster: '?1',
    // The mirror of a followed page loads the styles and pictures of its story on the board.
    crossOriginResourcePolicy: 'same-site',
    strictTransportSecurity: 'max-age=31536000; includeSubDomains',
    // This older header knows no other origin, so it would refuse the frames of the board.
    xFrameOptions: false,
  }),
);

pagesApp.use(authenticate);
// The board reads `storybooks.json` of a version and `index.json` of each Storybook from here.
pagesApp.use(cors({ credentials: true, origin: env.BOARD_ORIGIN }));

pagesApp.get('/boards/:board/versions/:version/:path{.+}', selectBoard, async (context) => {
  const { path, version } = context.req.param();
  const key = await context.var.board.findFileKey(version, path);
  const file = key === undefined ? null : await context.env.STORIES.get(key);

  if (file === null) {
    return context.json({ error: 'UNKNOWN_FILE' }, NOT_FOUND);
  }

  return context.body(file.body, {
    headers: {
      'cache-control': 'private, max-age=31536000, immutable',
      'content-type': getMimeType(path) ?? 'application/octet-stream',
    },
  });
});

pagesApp.notFound((context) => context.json({ error: 'UNKNOWN_FILE' }, NOT_FOUND));
