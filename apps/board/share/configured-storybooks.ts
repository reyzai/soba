import path from 'node:path';

import type { ConfigFile } from './config-file.ts';
import type { StorybookTask } from './storybook-builds.ts';
import type { Storybook } from './storybook.ts';

export function listStorybooks({
  config,
  folder: configFolder,
}: ConfigFile): readonly (Storybook & StorybookTask)[] {
  return config.storybooks.map(({ buildTask, folder, prefix }) => ({
    buildTask,
    folder: path.resolve(configFolder, folder),
    prefix,
  }));
}
