import { LOCAL_PORT } from '@soba/config';
import { parseArgs } from 'node:util';
import { z } from 'zod';

import { serveTools } from './mcp/serve-tools.ts';
import { runAndPrintFailure } from './run-command.ts';

const LARGEST_PORT = 65_535;
const PORT = z.coerce.number().int().positive().max(LARGEST_PORT);

// The standard output belongs to the protocol, so each other word goes to the standard error.
const isDone = await runAndPrintFailure(async () => {
  const { values } = parseArgs({
    options: { port: { default: String(LOCAL_PORT), type: 'string' } },
  });

  const port = PORT.safeParse(values.port);

  if (!port.success) {
    throw new Error('Give the port of the board on this computer: --port <number>');
  }

  await serveTools(`http://localhost:${port.data}`);
});

if (!isDone) {
  process.exitCode = 1;
}
