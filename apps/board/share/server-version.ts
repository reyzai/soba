import { env, execPath, execve } from 'node:process';
import { parseArgs } from 'node:util';
import { z } from 'zod';

import packageJson from '#package.json' with { type: 'json' };

import type { Command, CommandName } from './commands.ts';

import { openAccessSession } from './access.ts';
import { COMMANDS } from './commands.ts';
import { findConfigFile } from './config-file.ts';
import { runAndPrintFailure } from './run-command.ts';
import { findServerAddress } from './server-address.ts';
import { ServerClient } from './server-client.ts';
import { signIn } from './sign-in.ts';
import { installRelease } from './soba-release.ts';

// The commands that work with the server. A person starts the ones with `true`, so they can open the sign-in.
const SERVER_COMMANDS: ReadonlyMap<CommandName, boolean> = new Map([
  ['delete', false],
  ['link', true],
  ['publish', false],
  ['share', true],
  ['texts', true],
]);

// An older one needs the addon in the project.
const FIRST_VERSION = '0.6.0';

const SERVER = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/u) });

function isOlder(version: string, other: string): boolean {
  return version.localeCompare(other, 'en', { numeric: true }) < 0;
}

async function readServerVersion(name: CommandName, args: readonly string[]): Promise<string> {
  const { options }: Command = COMMANDS[name];
  const { values } = parseArgs({ allowPositionals: true, args: [...args], options });
  const given = z.string().optional().parse(values['server']);
  // A newer Soba can know a setting that this one does not know.
  const settings = await findConfigFile(process.cwd(), { warn: () => undefined });
  const address = findServerAddress(given, settings?.config);
  const open = SERVER_COMMANDS.get(name) === true ? signIn : openAccessSession;
  const { headers } = await open(address);
  const { version } = await new ServerClient({ address, headers }).readJson('/api/server', SERVER);

  return version;
}

// Undefined when the server does not say it. The command then runs into the same problem, and tells the person.
async function findServerVersion(
  name: CommandName,
  args: readonly string[],
): Promise<string | undefined> {
  try {
    return await readServerVersion(name, args);
  } catch {
    return undefined;
  }
}

/*
 * A command and its server always have one version, so nobody updates Soba in a project. With another version on the
 * server, npm brings that one, and it takes the place of this process.
 */
export async function switchToServerVersion(
  name: CommandName,
  args: readonly string[],
): Promise<void> {
  if (!SERVER_COMMANDS.has(name)) {
    return;
  }

  const version = await findServerVersion(name, args);

  if (version === undefined || version === packageJson.version || isOlder(version, FIRST_VERSION)) {
    return;
  }

  process.stderr.write(`The server has Soba ${version}, so this command runs with it.\n`);

  const isDone = await runAndPrintFailure(async () => {
    const program = await installRelease(version);

    // Only Windows has no such call. No command of the server needs the token of Cloudflare.
    execve?.(execPath, [execPath, program, name, ...args], {
      ...env,
      CLOUDFLARE_API_TOKEN: '',
    });
  });

  if (!isDone) {
    process.stderr.write(`Going on with Soba ${packageJson.version}.\n`);
  }
}
