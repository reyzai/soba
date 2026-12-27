import path from 'node:path';

import type { ConfigFile } from './config-file.ts';
import type { StorybookApp } from './storybook-builds.ts';
import type { Storybook } from './storybook.ts';

export function listStorybooks({
  config,
  folder: configFolder,
}: ConfigFile): readonly (Storybook & StorybookApp)[] {
  return config.storybooks.map(({ app, build, folder, prefix, sources }) => {
    const appFolder = path.resolve(configFolder, app);

    return { app: appFolder, build, folder: path.resolve(appFolder, folder), prefix, sources };
  });
}
