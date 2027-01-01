import type { Config } from '@soba/config';

import { SOBA_COMMAND } from '@soba/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

const MANAGER = z.object({ name: z.string(), onFail: z.string().optional() });

const ONE_MANAGER = MANAGER.transform((manager) => [manager]);
const MANAGERS = z.union([ONE_MANAGER, z.array(MANAGER)]);
const DEV_ENGINES = z.object({ packageManager: MANAGERS });
const PACKAGE = z.object({ devEngines: DEV_ENGINES });

const NPM = 'npm';

// Npm goes on with these, and stops without one.
const HARMLESS = new Set(['ignore', 'warn']);

// How each package manager runs a package that the project does not have.
const RUNNERS = new Map([
  ['bun', 'bunx'],
  ['pnpm', 'pnpm dlx'],
  ['yarn', 'yarn dlx'],
]);

// `npx` stops in a project whose `devEngines` names only other package managers.
async function findRunner(folder: string): Promise<string | undefined> {
  try {
    const file = await readFile(path.join(folder, 'package.json'), 'utf-8');
    const { packageManager: managers } = PACKAGE.parse(JSON.parse(file)).devEngines;

    if (managers.some(({ name }) => name === NPM) || HARMLESS.has(managers.at(-1)?.onFail ?? '')) {
      return undefined;
    }

    return managers.map(({ name }) => RUNNERS.get(name)).find((runner) => runner !== undefined);
  } catch {
    // Most projects name no package manager there.
    return undefined;
  }
}

// Gives the commands of the settings the program that works in the project.
export async function fitCommands(config: Config, folder: string): Promise<Config> {
  const runner = await findRunner(folder);

  if (runner === undefined) {
    return config;
  }

  const sobaCommand = `${runner} @reyzai/soba@latest`;
  const { publish, start, texts } = config.commands;

  return {
    ...config,
    commands: {
      publish: publish.replace(SOBA_COMMAND, sobaCommand),
      start: start.replace(SOBA_COMMAND, sobaCommand),
      texts: texts.replace(SOBA_COMMAND, sobaCommand),
    },
  };
}
