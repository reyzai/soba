import { constants, setPriority } from 'node:os';

import { readConfigFile } from './config-file.ts';
import { listStorybooks } from './configured-storybooks.ts';
import { runAndPrintFailure } from './run-command.ts';
import { readServerAddress } from './server-address.ts';
import { startSharing } from './share-branch.ts';

// A save every few seconds starts no build. The pause between two edits of a person or an agent does.
const REST_MS = 10_000;

// The first wait before the command publishes again to a server that gives no answer.
const FIRST_RETRY_MS = 5000;

// The builds run in processes of this one, and take its low priority.
setPriority(constants.priority.PRIORITY_LOW);

const isDone = await runAndPrintFailure(async () => {
  const configFile = await readConfigFile();

  await startSharing({
    address: readServerAddress(configFile.config),
    firstRetryMs: FIRST_RETRY_MS,
    restMs: REST_MS,
    storybooks: listStorybooks(configFile),
  });
});

if (!isDone) {
  process.exitCode = 1;
}
