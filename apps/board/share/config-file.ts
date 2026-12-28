import type { Config } from '@soba/config';

import { CONFIG_FILE, parseConfig } from '@soba/config';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

export interface ConfigFile {
  readonly config: Config;
  // The paths in the settings start here.
  readonly folder: string;
}

async function findConfigFolder(start: string): Promise<string | undefined> {
  try {
    await access(path.join(start, CONFIG_FILE));

    return start;
  } catch {
    const parent = path.dirname(start);

    if (parent === start) {
      return undefined;
    }

    return findConfigFolder(parent);
  }
}

// What a program does with a setting of a newer Soba. Without `warn`, it refuses the file.
interface ReadOptions {
  readonly warn?: (warning: string) => void;
}

// Undefined when neither the folder nor one above it has the file.
export async function findConfigFile(
  start: string = process.cwd(),
  { warn }: ReadOptions = {},
): Promise<ConfigFile | undefined> {
  const folder = await findConfigFolder(start);

  if (folder === undefined) {
    return undefined;
  }

  const text = await readFile(path.join(folder, CONFIG_FILE), 'utf-8');

  return { config: parseConfig(text, warn), folder };
}

export async function readConfigFile(start?: string, options?: ReadOptions): Promise<ConfigFile> {
  const configFile = await findConfigFile(start, options);

  if (configFile === undefined) {
    throw new Error(`No ${CONFIG_FILE} is in this folder or in one above it.`);
  }

  return configFile;
}
