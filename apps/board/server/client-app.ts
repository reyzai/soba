import { CONFIG_FILE } from '@soba/config';
import { Hono } from 'hono';

import type { AppEnv } from '#server/middleware.ts';

import { readBoardConfig } from '#server/board-config.ts';
import { addConfigToPage } from '#server/config-page.ts';
import { readClientFile } from '#server/deployed-config.ts';

const OK = 200;

// The page of the board and its files.
export const clientApp = new Hono<AppEnv>();

// The client is the same for each team and each project, so the page gets the settings here. The browser asks for the page
// each time, because the tag of the file does not change with the settings.
clientApp.get('/', async ({ env, html, req }) => {
  const [page, config] = await Promise.all([
    readClientFile(env, '/'),
    readBoardConfig(env, new URL(req.url)),
  ]);

  return html(addConfigToPage(page, config), OK, { 'cache-control': 'no-cache' });
});

// The file as a whole is for the Worker. The page has the part that the board shows.
clientApp.get(`/${CONFIG_FILE}`, async (context) => context.notFound());

clientApp.get('*', async (context) => {
  const asset = await context.env.CLIENT.fetch(context.req.raw);

  // The headers of a fetched response are read-only. A new response takes the security headers.
  return new Response(asset.body, asset);
});
