import type { IncomingMessage } from 'node:http';
import type { HotUpdateOptions, Rolldown, ViteDevServer } from 'vite';

import { findBoardOrigin } from '@soba/bridge/origins';
import { CONFIG_FILE, LOCAL_PORT } from '@soba/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { watchFile } from 'node:fs';
import path from 'node:path';
import sirv from 'sirv';
import { defineConfig } from 'vite';

import { addConfigToPage, requireConfigPlaceholder } from './server/config-page.ts';
import { readConfigFile } from './share/config-file.ts';
import { listStorybooks } from './share/configured-storybooks.ts';
import { serveSettingsFolder } from './share/settings-folder.ts';
import { STORIES_BUILT } from './src/stories-built.ts';

const CHECK_EVERY_MS = 500;
const NOT_FOUND = 404;
const REST_MS = 500;

// The board reads the lists of a Storybook, and only the hostname of the pages has the rest.
const LIST_FILE_PATH = /^\/(?:flows|index)\.json(?:$|\?)/u;

function isForPages({ headers }: IncomingMessage): boolean {
  return findBoardOrigin(`http://${headers.host ?? ''}`) !== undefined;
}

async function addStories({ middlewares, ws }: ViteDevServer): Promise<void> {
  for (const { folder, prefix } of listStorybooks(await readConfigFile())) {
    const serve = sirv(folder, { dev: true });

    // A build can replace the whole folder. A watcher of the folder then stays on the old one, and a
    // check of the path does not. A build can also write in place, and the page is one of its last files.
    watchFile(path.join(folder, 'iframe.html'), { interval: CHECK_EVERY_MS }, ({ mtimeMs }) => {
      if (mtimeMs > 0) {
        setTimeout(() => {
          ws.send({ data: prefix, event: STORIES_BUILT, type: 'custom' });
        }, REST_MS);
      }
    });

    middlewares.use(`/${prefix}`, (request, response, next) => {
      if (!isForPages(request) && !LIST_FILE_PATH.test(request.url ?? '')) {
        next();

        return;
      }

      // An origin that asks for it gets a process of its own, also beside a board of the same site.
      response.setHeader('Origin-Agent-Cluster', '?1');
      serve(request, response, next);
    });
  }

  // Every other address of the pages' hostname is no page.
  middlewares.use((request, response, next) => {
    if (!isForPages(request)) {
      next();

      return;
    }

    response.writeHead(NOT_FOUND).end();
  });
}

// Vite calls the hook once for each environment, and one restart is enough.
async function restartWithNewConfig(
  this: { readonly environment: { readonly name: string } },
  { file, server }: HotUpdateOptions,
): Promise<void> {
  if (path.basename(file) === CONFIG_FILE && this.environment.name === 'client') {
    await server.restart();
  }
}

async function addConfig(page: string): Promise<string> {
  const { config } = await readConfigFile();

  return addConfigToPage(page, config);
}

// The built client is the same for each team, so the Worker adds the settings of this file to its page.
async function writeConfig(this: Rolldown.PluginContext): Promise<void> {
  const { config } = await readConfigFile();

  this.emitFile({ fileName: CONFIG_FILE, source: JSON.stringify(config), type: 'asset' });
}

export default defineConfig({
  // A missing file answers 404, never the page of the board.
  appType: 'mpa',
  plugins: [
    tailwindcss(),
    react({ compiler: { reportDiagnostics: true } }),
    { configureServer: addStories, name: 'serve-stories' },
    serveSettingsFolder(),
    {
      apply: 'serve',
      hotUpdate: restartWithNewConfig,
      name: 'add-config',
      transformIndexHtml: addConfig,
    },
    {
      apply: 'build',
      generateBundle: writeConfig,
      name: 'write-config',
      // The page as it is after every other step of the build.
      transformIndexHtml: { handler: requireConfigPlaceholder, order: 'post' },
    },
  ],
  // Another branch's board can hold the port. Vite then takes the next one, so two run side by side.
  server: { port: LOCAL_PORT },
});
