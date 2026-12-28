import path from 'node:path';
import { env } from 'node:process';

// Any package of a project can put a program here, with the name of another one.
const PACKAGE_PROGRAMS = path.join('node_modules', '.bin');

const CLOUDFLARE_VARIABLE = /^(?:CF|CLOUDFLARE)_/u;

function isOutsidePackages(folder: string): boolean {
  return path.isAbsolute(folder) && !path.resolve(folder).endsWith(PACKAGE_PROGRAMS);
}

/*
 * The variables for a program of the computer, such as `git` or `gh`. A package manager puts the programs of the
 * project before those of the computer, and the keys of Cloudflare are for no other program.
 */
export function toProgramEnvironment(): NodeJS.ProcessEnv {
  const folders = env['PATH']?.split(path.delimiter).filter((folder) => isOutsidePackages(folder));

  return {
    ...Object.fromEntries(Object.entries(env).filter(([name]) => !CLOUDFLARE_VARIABLE.test(name))),
    PATH: folders?.join(path.delimiter),
  };
}
