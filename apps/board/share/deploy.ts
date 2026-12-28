import { CONFIG_FILE } from '@soba/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { readConfigFile } from './config-file.ts';
import { deployServer } from './deploy-server.ts';
import { runAndPrintFailure } from './run-command.ts';
import { readServerAddress } from './server-address.ts';

// A lost connection is often back at once.
const FIRST_RETRY_MS = 1000;

const TIME_LIMIT_MS = 300_000;

const isDone = await runAndPrintFailure(async () => {
  const { config, folder } = await readConfigFile();

  await deployServer({
    address: readServerAddress(config),
    config: await readFile(path.join(folder, CONFIG_FILE), 'utf-8'),
    defaultBranch: config.defaultBranch,
    firstRetryMs: FIRST_RETRY_MS,
    project: config.project,
    timeLimitMs: TIME_LIMIT_MS,
  });
});

if (!isDone) {
  process.exitCode = 1;
}
