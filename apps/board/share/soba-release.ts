import { mkdir, mkdtemp, rename } from 'node:fs/promises';
import path from 'node:path';

import { CACHE } from './cloudflare/wrangler.ts';
import { hasFile } from './has-file.ts';
import { toProgramEnvironment } from './program-environment.ts';
import { runProgram } from './run-program.ts';

const PRIVATE = 0o700;
const FOLDER = path.join(CACHE, 'releases');
const PROGRAM = 'node_modules/@reyzai/soba/commands/soba.js';

// The npm that started this command hands its settings on, and some can come from a file of the project.
function toNpmEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(toProgramEnvironment()).filter(([name]) => !name.startsWith('npm_')),
  );
}

/*
 * Answers the program of a release of Soba, and installs the release when it is not here. The command gets the sign-in of a
 * person. So npm works outside the project, where no `.npmrc` of a stranger can name another registry.
 */
export async function installRelease(version: string): Promise<string> {
  const folder = path.join(FOLDER, version);
  const program = path.join(folder, PROGRAM);

  if (await hasFile(program)) {
    return program;
  }

  await mkdir(FOLDER, { mode: PRIVATE, recursive: true });

  // Two commands can start at once, so each one installs aside, and a whole folder appears.
  const unfinished = await mkdtemp(path.join(FOLDER, 'unfinished-'));

  await runProgram(
    'npm',
    [
      'install',
      `@reyzai/soba@${version}`,
      '--prefix',
      unfinished,
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--loglevel=error',
    ],
    { cwd: unfinished, env: toNpmEnvironment() },
  );

  try {
    await rename(unfinished, folder);
  } catch (error) {
    if (!(await hasFile(program))) {
      throw error;
    }
  }

  return program;
}
