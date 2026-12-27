import type { Config } from '@soba/config';

import { SERVER_ADDRESS } from '@soba/config';
import { parseArgs } from 'node:util';
import { z } from 'zod';

// The server in the arguments of the command, or the one of the team.
export function readServerAddress({ server }: Config): string {
  const { values } = parseArgs({ options: { server: { type: 'string' } } });
  const address = values.server ?? server?.address;

  if (address === undefined) {
    throw new Error(
      'Give the server: --server https://<host>. Or set `server` in soba.config.json.',
    );
  }

  const checked = SERVER_ADDRESS.safeParse(address);

  if (!checked.success) {
    throw new Error(z.prettifyError(checked.error));
  }

  return checked.data;
}
