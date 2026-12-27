import type { Options, StorybookConfigRaw } from 'storybook/internal/types';

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolvePathInStorybookCache } from 'storybook/internal/common';

import type { CatalogFiles } from './read-catalogs.ts';

import { TEXTS_FILE } from './message-texts.ts';
import { readCatalogs } from './read-catalogs.ts';

export interface BridgeOptions {
  // The message files, for the Text mode of the board. Their paths start at the folder of `main.ts`.
  readonly catalogs?: readonly CatalogFiles[];
}

type StaticFolders = NonNullable<StorybookConfigRaw['staticDirs']>;

// Storybook copies the static folders into the build, whatever its bundler is.
async function addTexts(
  folders: StaticFolders | undefined,
  { catalogs, configDir }: BridgeOptions & Pick<Options, 'configDir'>,
): Promise<StaticFolders> {
  if (catalogs === undefined) {
    return folders ?? [];
  }

  const folder = resolvePathInStorybookCache('texts', 'soba');
  const content = await readCatalogs(catalogs, configDir);

  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, TEXTS_FILE), JSON.stringify(content));

  return [...(folders ?? []), folder];
}

// Storybook asks a preset for this name.
export { addTexts as staticDirs };
