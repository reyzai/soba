import path from 'node:path';

import { runAndPrintFailure } from '#share/run-command.ts';
import { startBoard } from '#share/start-board.ts';

const REST_MS = 300;

// The command with a short wait, a free port and the page of the tests.
const isDone = await runAndPrintFailure(async () =>
  startBoard({ client: path.join(import.meta.dirname, '../client'), port: 0, restMs: REST_MS }),
);

process.exitCode = isDone ? 0 : 1;
