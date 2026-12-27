import { toBranchBoard } from '#server/branch-board.ts';

import { readConfigFile } from './config-file.ts';
import { runAndPrintFailure } from './run-command.ts';
import { readServerAddress } from './server-address.ts';
import { openTextPullRequest } from './text-pull-request.ts';

const isDone = await runAndPrintFailure(async () => {
  const { config } = await readConfigFile();
  const { defaultBranch, texts } = config;

  if (texts === undefined) {
    throw new Error('Set `texts` in soba.config.json, so people can change texts on the board.');
  }

  await openTextPullRequest({
    ...texts,
    address: readServerAddress(config),
    base: defaultBranch,
    board: toBranchBoard(defaultBranch),
  });
});

if (!isDone) {
  process.exitCode = 1;
}
