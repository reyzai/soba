import { argv } from 'node:process';

import { runAndPrintFailure } from '#share/run-command.ts';
import { openTextPullRequest } from '#share/text-pull-request.ts';

const [address = '', board = '', ...install] = argv.slice(2);

// The command with the message files of a test repo.
const isDone = await runAndPrintFailure(async () =>
  openTextPullRequest({
    address,
    base: 'main',
    board,
    branch: 'soba/texts',
    install,
    installHint: 'Load the environment of the repo, and run the command again.',
    messageFolders: ['apps/web/messages'],
    title: 'fix(i18n): take the new texts',
  }),
);

process.exitCode = isDone ? 0 : 1;
