import { parseArgs } from 'node:util';

import { COMMANDS } from './commands.ts';
import { findConfigFile } from './config-file.ts';
import { deleteLiveBoards } from './live-boards.ts';
import { openNamedBoard } from './open-board.ts';
import { runAndPrintFailure } from './run-command.ts';
import { findServerAddress } from './server-address.ts';

// The end of a branch: its board goes, with every version and comment.
async function deleteBoard(): Promise<void> {
  const { values } = parseArgs({ options: COMMANDS.delete.options });
  const { board, branch: branches = [], server: givenAddress } = values;

  if (board === undefined && branches.length === 0) {
    throw new Error(
      'Give your git branch: --branch <git branch>. CI gives the board of the branch: --board branch:<git branch>',
    );
  }

  const { config } = (await findConfigFile()) ?? {};
  const address = findServerAddress(givenAddress, config);

  if (branches.length > 0) {
    await deleteLiveBoards({ address, config }, branches);
  }

  if (board !== undefined) {
    const { name, server } = await openNamedBoard({ address, config }, board);

    await server.deleteBoard();
    process.stderr.write(`Deleted ${name}.\n`);
  }
}

if (!(await runAndPrintFailure(deleteBoard))) {
  process.exitCode = 1;
}
