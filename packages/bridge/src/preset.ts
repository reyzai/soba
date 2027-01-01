import type { Options, StorybookConfigRaw } from 'storybook/internal/types';
import type { InlineConfig, Plugin } from 'vite';

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';
import { resolvePathInStorybookCache } from 'storybook/internal/common';

import type { CatalogFiles } from './read-catalogs.ts';

import { TEXTS_FILE } from './message-texts.ts';
import { readCatalogs } from './read-catalogs.ts';
import { trackCode } from './track-code.ts';

export interface BridgeOptions {
  // The message files, for the Text mode of the board. Their paths start at the folder of `main.ts`.
  readonly catalogs?: readonly CatalogFiles[];
}

// The settings of webpack that the addon changes.
interface WebpackConfig {
  readonly resolve?: { readonly alias?: Readonly<Record<string, string>> };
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

// The name of this package in a project that installed it.
const PACKAGE = '@reyzai/soba-bridge';

// The first name is the one in the repository of Soba.
const PACKAGE_FILE = /^@(?:soba\/bridge|reyzai\/soba-bridge)(?:\/(?<name>[\w-]+))?$/u;

/*
 * Gives the code of the project this copy of the package, whether it installed one or not. The page reads its marks in
 * the module that made them, so two copies on one page would not find them.
 */
function shareOwnCopy(): Plugin {
  return {
    enforce: 'pre',
    name: 'soba-share-own-copy',
    resolveId: (id): string | null => {
      const found = PACKAGE_FILE.exec(id);
      const name = found?.groups?.['name'] ?? 'index';

      return found === null
        ? null
        : path.join(import.meta.dirname, `${name}${path.extname(import.meta.filename)}`);
    },
  };
}

// Only Soba sets this folder. So the Storybook that a team builds for itself keeps its code as it is.
function addPlugins(config: InlineConfig): InlineConfig {
  const isOfSoba = env['SBCONFIG_OUTPUT_DIR'] !== undefined;

  return {
    ...config,
    plugins: [...(config.plugins ?? []), shareOwnCopy(), ...(isOfSoba ? [trackCode()] : [])],
  };
}

function addWebpackAlias(config: WebpackConfig): WebpackConfig {
  const { resolve } = config;

  return {
    ...config,
    resolve: { ...resolve, alias: { ...resolve?.alias, [PACKAGE]: import.meta.dirname } },
  };
}

// Storybook asks a preset for these names.
export { addPlugins as viteFinal, addTexts as staticDirs, addWebpackAlias as webpackFinal };
