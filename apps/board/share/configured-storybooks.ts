import path from 'node:path';

import type { ConfigFile } from './config-file.ts';
import type { StorybookApp } from './storybook-builds.ts';

export function listStorybooks({ config, folder }: ConfigFile): readonly StorybookApp[] {
  return config.storybooks.map(({ app, build, prefix, sources }) => ({
    app: path.resolve(folder, app),
    build,
    prefix,
    sources,
  }));
}
