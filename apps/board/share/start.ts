import { LOCAL_PORT } from '@soba/config';
import path from 'node:path';

import { runAndPrintFailure } from './run-command.ts';
import { startBoard } from './start-board.ts';

// A save every second or two starts no build. The pause between two edits does.
const REST_MS = 3000;

const isDone = await runAndPrintFailure(async () =>
  startBoard({
    client: path.join(import.meta.dirname, '../dist/client'),
    port: LOCAL_PORT,
    restMs: REST_MS,
  }),
);

if (!isDone) {
  process.exitCode = 1;
}
