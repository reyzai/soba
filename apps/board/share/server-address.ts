import type { Config } from '@soba/config';

import { SERVER_ADDRESS } from '@soba/config';
import { parseArgs } from 'node:util';
import { z } from 'zod';

// The server that the person gave, or the one of the team.
export function findServerAddress(given: string | undefined, config: Config | undefined): string {
  const address = given ?? config?.server?.address;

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

// For a command that takes no other argument.
export function readServerAddress(config: Config): string {
  const { values } = parseArgs({ options: { server: { type: 'string' } } });

  return findServerAddress(values.server, config);
}
