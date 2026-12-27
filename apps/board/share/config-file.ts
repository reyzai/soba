import type { Config } from '@soba/config';

import { CONFIG_FILE, parseConfig } from '@soba/config';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

export interface ConfigFile {
  readonly config: Config;
  // The paths in the settings start here.
  readonly folder: string;
}

async function findConfigFolder(start: string): Promise<string> {
  try {
    await access(path.join(start, CONFIG_FILE));

    return start;
  } catch {
    const parent = path.dirname(start);

    if (parent === start) {
      throw new Error(`No ${CONFIG_FILE} is in this folder or in one above it.`);
    }

    return findConfigFolder(parent);
  }
}

export async function readConfigFile(): Promise<ConfigFile> {
  const folder = await findConfigFolder(process.cwd());

  return { config: parseConfig(await readFile(path.join(folder, CONFIG_FILE), 'utf-8')), folder };
}
