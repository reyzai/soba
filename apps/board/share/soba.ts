#!/usr/bin/env node
import { SOBA_COMMAND } from '@soba/config';
import { argv } from 'node:process';
import { parseArgs } from 'node:util';

import type { Command, CommandName } from './commands.ts';

import { COMMANDS, isCommandName } from './commands.ts';
import { formatCommandHelp, formatOverview } from './format-help.ts';

// A command reads its own arguments, and only its own packages load. The build finds each file by its name here.
const PROGRAMS = {
  'check-flows': async (): Promise<object> => import('./check-flows.ts'),
  delete: async (): Promise<object> => import('./delete.ts'),
  deploy: async (): Promise<object> => import('./deploy.ts'),
  link: async (): Promise<object> => import('./link.ts'),
  mcp: async (): Promise<object> => import('./mcp.ts'),
  publish: async (): Promise<object> => import('./publish.ts'),
  setup: async (): Promise<object> => import('./setup.ts'),
  share: async (): Promise<object> => import('./share.ts'),
  start: async (): Promise<object> => import('./start.ts'),
  texts: async (): Promise<object> => import('./publish-texts.ts'),
} satisfies Readonly<Record<CommandName, () => Promise<object>>>;

function refuse(problem: string, help: string): void {
  process.stderr.write(`${problem}\nTo see the help, run: ${help}\n`);
  process.exitCode = 1;
}

// Says what is wrong with the arguments, before the command does anything.
function findProblem(name: CommandName, args: readonly string[]): string | undefined {
  const { options, positionals }: Command = COMMANDS[name];

  try {
    parseArgs({ allowPositionals: positionals !== undefined, args: [...args], options });

    return undefined;
  } catch (error) {
    // The second sentence of Node explains a rare case, and hides the first one.
    return error instanceof Error ? error.message.split('. ', 1).join('') : String(error);
  }
}

async function runArguments([name = '', ...args]: readonly string[]): Promise<void> {
  if (name === '' || name === '--help' || name === '-h') {
    process.stdout.write(`${formatOverview()}\n`);

    return;
  }

  if (!isCommandName(name)) {
    refuse(`Soba has no command "${name}".`, `${SOBA_COMMAND} --help`);

    return;
  }

  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(`${formatCommandHelp(name)}\n`);

    return;
  }

  const problem = findProblem(name, args);

  if (problem !== undefined) {
    refuse(problem, `${SOBA_COMMAND} ${name} --help`);

    return;
  }

  const { switchToServerVersion } = await import('./server-version.ts');

  await switchToServerVersion(name, args);
  argv.splice(2, 1);
  await PROGRAMS[name]();
}

await runArguments(argv.slice(2));
