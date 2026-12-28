import type { Catalogs } from '@soba/bridge/message-texts';

import { CATALOGS, dropPrototype, TEXTS_FILE } from '@soba/bridge/message-texts';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { Storybook } from './storybook.ts';

async function readCatalogs({ folder }: Storybook): Promise<Catalogs> {
  try {
    const content = await readFile(path.join(folder, TEXTS_FILE), 'utf-8');

    return CATALOGS.parse(JSON.parse(content));
  } catch {
    // A Storybook without marks has no such file.
    return {};
  }
}

// The messages of the Storybooks that this computer built.
export async function readBuiltCatalogs(storybooks: readonly Storybook[]): Promise<Catalogs> {
  const catalogs = await Promise.all(storybooks.map(async (storybook) => readCatalogs(storybook)));

  return dropPrototype(Object.fromEntries(catalogs.flatMap((other) => Object.entries(other))));
}
