import { argv } from 'node:process';

import { runAndPrintFailure } from '#share/run-command.ts';
import { startSharing } from '#share/share-branch.ts';

const FIRST_RETRY_MS = 300;
const REST_MS = 300;

const [address = '', option] = argv.slice(2);

// The command with short waits.
const isDone = await runAndPrintFailure(async () =>
  startSharing({
    address,
    firstRetryMs: FIRST_RETRY_MS,
    restMs: REST_MS,
    takesTexts: option !== '--no-texts',
  }),
);

process.exitCode = isDone ? 0 : 1;
