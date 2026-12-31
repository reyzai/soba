import { env } from 'node:process';

// The name of the addon in this repository, and in a release.
const PACKAGES = ['@soba/bridge', '@reyzai/soba-bridge'];

function findRegister(): string {
  for (const name of PACKAGES) {
    try {
      return import.meta.resolve(`${name}/register`);
    } catch {
      // The other name is the one here.
    }
  }

  throw new Error(`The package ${PACKAGES.at(-1)} is missing beside this one. Install Soba again.`);
}

/*
 * The options for Node that put the addon of Soba into a Storybook, for the variable `NODE_OPTIONS` of its build. The
 * program of a team can start Storybook over a script or a task runner, and each of them passes this variable on.
 */
export function toBuildNodeOptions(): string {
  return [env['NODE_OPTIONS'], `--import=${findRegister()}`].filter(Boolean).join(' ');
}
