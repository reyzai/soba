import type { HotUpdateOptions, Rolldown, ViteDevServer } from 'vite';

import { CONFIG_FILE, LOCAL_PORT } from '@soba/config';
import { formatNotices, readBundleNotices, readNotices } from '@soba/notices';
import { writeMetafile } from '@soba/notices/metafile';
import { NOTICES_FILE } from '@soba/notices/notices-file';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { watchFile } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

import { listBuiltStorybooks } from './dev/built-storybooks.ts';
import { NOTICES_HINT } from './dev/notices-hint.ts';
import { addConfigToPage, requireConfigPlaceholder } from './server/config-page.ts';
import { readConfigFile } from './share/config-file.ts';
import { LocalComments } from './share/local-comments.ts';
import { StoryServer } from './share/story-server.ts';

const CHECK_EVERY_MS = 500;
const REST_MS = 500;

const REPOSITORY = path.join(import.meta.dirname, '../..');
const METAFILE = 'dist/client-metafile.json';

async function addStories({ middlewares }: ViteDevServer): Promise<void> {
  const configFile = await readConfigFile();
  const stories = new StoryServer(configFile.folder, await LocalComments.open(configFile.folder));

  for (const storybook of listBuiltStorybooks(configFile)) {
    stories.show(storybook);

    // A build can replace the whole folder. A watcher of the folder then stays on the old one, and a
    // check of the path does not. A build can also write in place, and the page is one of its last files.
    watchFile(
      path.join(storybook.folder, 'iframe.html'),
      { interval: CHECK_EVERY_MS },
      ({ mtimeMs }) => {
        if (mtimeMs > 0) {
          setTimeout(() => {
            stories.show(storybook);
          }, REST_MS);
        }
      },
    );
  }

  middlewares.use((request, response, next) => {
    stories.answer(request, response, next);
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

// A release puts the notices of the commands and of the Worker into the same file.
async function writeNotices(this: Rolldown.PluginContext): Promise<void> {
  const notices = await Promise.all([
    readBundleNotices(METAFILE, { folder: import.meta.dirname, repository: REPOSITORY }),
    readNotices(path.join(REPOSITORY, 'packages/ui/third-party-notices.json')),
  ]);

  this.emitFile({ fileName: NOTICES_FILE, source: formatNotices(notices.flat()), type: 'asset' });
}

export default defineConfig({
  // A missing file answers 404, never the page of the board.
  appType: 'mpa',
  build: { outDir: 'dist/client' },
  plugins: [
    tailwindcss(),
    react({ compiler: { reportDiagnostics: true } }),
    { configureServer: addStories, name: 'serve-stories' },
    NOTICES_HINT,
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
    writeMetafile(METAFILE),
    // It reads the metafile, so it comes after it.
    { apply: 'build', generateBundle: writeNotices, name: 'write-notices' },
  ],
  // Another branch's board can hold the port. Vite then takes the next one, so two run side by side.
  server: { port: LOCAL_PORT },
});
