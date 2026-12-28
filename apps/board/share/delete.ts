import { parseArgs } from 'node:util';

import { COMMANDS } from './commands.ts';
import { findConfigFile } from './config-file.ts';
import { openNamedBoard } from './open-board.ts';
import { runAndPrintFailure } from './run-command.ts';
import { findServerAddress } from './server-address.ts';

// The end of a branch: its board goes, with every version and comment.
async function deleteBoard(): Promise<void> {
  const { values } = parseArgs({ options: COMMANDS.delete.options });

  if (values.board === undefined) {
    throw new Error('Give the board of the branch: --board branch:<git branch>');
  }

  const { config } = (await findConfigFile()) ?? {};
  const address = findServerAddress(values.server, config);
  const { name, server } = await openNamedBoard({ address, config }, values.board);

  await server.deleteBoard();
  process.stderr.write(`Deleted ${name}.\n`);
}

if (!(await runAndPrintFailure(deleteBoard))) {
  process.exitCode = 1;
}
