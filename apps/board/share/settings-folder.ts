import type { Plugin, ViteDevServer } from 'vite';

import { z } from 'zod';

import { readConfigFile } from './config-file.ts';

// No Storybook has a dot in its prefix, so this never hides one.
export const SETTINGS_FOLDER_FILE = 'settings-folder.json';

export const SETTINGS_FOLDER = z.object({ folder: z.string() });

async function addSettingsFolder({ middlewares }: ViteDevServer): Promise<void> {
  const { folder } = await readConfigFile();
  const answer = JSON.stringify({ folder } satisfies z.infer<typeof SETTINGS_FOLDER>);

  middlewares.use(`/${SETTINGS_FOLDER_FILE}`, (_request, response) => {
    response.setHeader('Content-Type', 'application/json').end(answer);
  });
}

// Tells which project the board on this computer shows, because each worktree can run its own.
export function serveSettingsFolder(): Plugin {
  return { configureServer: addSettingsFolder, name: 'serve-settings-folder' };
}
