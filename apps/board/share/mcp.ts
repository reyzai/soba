import { LOCAL_PORT } from '@soba/config';
import { chdir, env } from 'node:process';
import { parseArgs } from 'node:util';
import { z } from 'zod';

import { COMMANDS } from './commands.ts';
import { serveTools } from './mcp/serve-tools.ts';
import { runAndPrintFailure } from './run-command.ts';

const LARGEST_PORT = 65_535;
const PORT = z.coerce.number().int().positive().max(LARGEST_PORT).optional();

// The board takes the next port when another worktree's board holds the first one.
const LOCAL_PORTS = Array.from({ length: 10 }, (_item, index) => LOCAL_PORT + index);

// The standard output belongs to the protocol, so each other word goes to the standard error.
const isDone = await runAndPrintFailure(async () => {
  const port = PORT.safeParse(env['SOBA_PORT']);

  if (!port.success) {
    throw new Error('Give the port of the board on this computer: SOBA_PORT=<number>');
  }

  const { values } = parseArgs({ options: COMMANDS.mcp.options });

  if (values.cwd !== undefined) {
    chdir(values.cwd);
  }

  await serveTools(port.data === undefined ? LOCAL_PORTS : [port.data]);
});

if (!isDone) {
  process.exitCode = 1;
}
