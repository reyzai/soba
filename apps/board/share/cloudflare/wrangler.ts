import { cp, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { execPath } from 'node:process';

import packageJson from '#package.json' with { type: 'json' };
import { PACKAGE_FOLDER } from '#share/package-folder.ts';
import { toProgramEnvironment } from '#share/program-environment.ts';
import { runProgram } from '#share/run-program.ts';

const PRIVATE = 0o700;

export const WRANGLER = `wrangler@${packageJson.devDependencies.wrangler}`;

/*
 * Programs such as npm and Wrangler look for others and for settings in each folder above the one where they work.
 * Above a folder for temporary files, another person of the computer could put some there.
 */
export const CACHE = path.join(homedir(), '.cache/soba');

const INSTALLATION = path.join(CACHE, 'wrangler');

// The lockfile names each package that Wrangler needs, with its hash. So each team runs what this repository tested.
const LOCKFILE = path.join(PACKAGE_FOLDER, 'wrangler');

// What Wrangler needs of the computer. Another variable could lead the token to another place.
const KEPT_VARIABLES = [
  'HOME',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'NODE_EXTRA_CA_CERTS',
  'NODE_USE_ENV_PROXY',
  'NODE_USE_SYSTEM_CA',
  'NO_PROXY',
  'PATH',
  'TMPDIR',
  'http_proxy',
  'https_proxy',
  'no_proxy',
];

export async function installWrangler(): Promise<void> {
  await mkdir(INSTALLATION, { mode: PRIVATE, recursive: true });
  await cp(LOCKFILE, INSTALLATION, { recursive: true });

  await runProgram(
    'npm',
    [
      'ci',
      '--prefix',
      INSTALLATION,
      // Wrangler needs none of the scripts of its dependencies.
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--prefer-offline',
      // A package manager that runs this command hands its own settings to npm, which names each one it does not know.
      '--loglevel=error',
    ],
    { cwd: INSTALLATION },
  );
}

export async function runWrangler(
  token: string,
  args: readonly string[],
  cwd: string,
): Promise<void> {
  const program = path.join(INSTALLATION, 'node_modules/wrangler/bin/wrangler.js');
  const env = toProgramEnvironment();

  await runProgram(execPath, [program, ...args], {
    cwd,
    env: {
      ...Object.fromEntries(KEPT_VARIABLES.map((name) => [name, env[name]])),
      CLOUDFLARE_API_TOKEN: token,
      WRANGLER_HIDE_BANNER: 'true',
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_WRITE_LOGS: 'false',
    },
  });
}
