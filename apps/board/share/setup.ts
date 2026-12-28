import { SERVER_ADDRESS } from '@soba/config';
import { parseArgs } from 'node:util';

import type { ConfigFile } from './config-file.ts';

import { COMMANDS } from './commands.ts';
import { readConfigFile } from './config-file.ts';
import { runAndPrintFailure } from './run-command.ts';
import { setUpServer } from './set-up-server.ts';
import { askPerson, hasPerson } from './terminal.ts';

// A lost connection is often back at once.
const FIRST_RETRY_MS = 1000;

// Cloudflare makes the certificate of a new host in some minutes.
const TIME_LIMIT_MS = 300_000;

async function readAddress(option: string | undefined, { config }: ConfigFile): Promise<string> {
  const known = option ?? config.server?.address;

  if (known === undefined && !hasPerson()) {
    throw new Error(
      'Give the address of the new server: --server https://<host>, such as https://design.example.com.',
    );
  }

  const address =
    known ??
    (await askPerson(
      'Which address does the server get? Write a hostname on a domain of your Cloudflare account, such as design.example.com: ',
    ));

  const checked = SERVER_ADDRESS.safeParse(
    address.includes('://') ? address : `https://${address.toLowerCase()}`,
  );

  if (!checked.success) {
    throw new Error(
      `"${address}" is no address of a server. Write it as https://design.example.com.`,
    );
  }

  return checked.data;
}

const isDone = await runAndPrintFailure(async () => {
  const { values } = parseArgs({ options: COMMANDS.setup.options });
  const configFile = await readConfigFile();

  await setUpServer({
    address: await readAddress(values.server, configFile),
    allow: values.allow ?? [],
    config: configFile.config,
    firstRetryMs: FIRST_RETRY_MS,
    folder: configFile.folder,
    isConfirmed: values.yes,
    printsSecret: values['print-secret'],
    timeLimitMs: TIME_LIMIT_MS,
  });
});

if (!isDone) {
  process.exitCode = 1;
}
