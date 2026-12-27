import path from 'node:path';

import type { ConfigFile } from '#share/config-file.ts';
import type { Storybook } from '#share/storybook.ts';

import { listStorybooks } from '#share/configured-storybooks.ts';

// The builds that `bun run example` makes. Storybook writes them into this folder by itself.
export function listBuiltStorybooks(configFile: ConfigFile): readonly Storybook[] {
  return listStorybooks(configFile).map(({ app, prefix }) => ({
    folder: path.join(app, 'storybook-static'),
    prefix,
  }));
}
