import type { Config } from '@soba/config';

import pMap from 'p-map';

import type { AllowedPeople } from './cloudflare/allowed-people.ts';
import type { Step } from './cloudflare/step.ts';
import type { ServerContext } from './cloudflare/team-server.ts';

import { findPeoplePolicy } from './cloudflare/access-policies.ts';
import { readAllowedPeople, refusePublicDomain } from './cloudflare/allowed-people.ts';
import { checkServer } from './cloudflare/check-server.ts';
import { createCloudflareClient } from './cloudflare/client.ts';
import { findTeamServer } from './cloudflare/prerequisites.ts';
import { readApiToken } from './cloudflare/read-api-token.ts';
import { SETUP_RIGHTS, toTokenLink } from './cloudflare/rights.ts';
import { readHost } from './cloudflare/team-server.ts';
import { retryUnavailable } from './retry-unavailable.ts';
import { printFailure } from './run-command.ts';
import { listSetupSteps } from './setup-steps.ts';
import { askPerson, askSecret, hasPerson } from './terminal.ts';

interface SetupOptions {
  readonly address: string;
  // Who may sign in, as a person wrote it. Empty keeps the people of an earlier run.
  readonly allow: readonly string[];
  readonly config: Config;
  // The first wait before the command asks Cloudflare again after no answer.
  readonly firstRetryMs: number;
  // The folder of the settings.
  readonly folder: string;
  readonly isConfirmed: boolean;
  readonly printsSecret: boolean;
  // How long the command waits for the certificates of new hosts.
  readonly timeLimitMs: number;
}

const UPDATE_GUIDE =
  'https://github.com/reyzai/soba/blob/main/apps/board/PACKAGE.md#keep-the-server-up-to-date';

const TOKEN_LINK = toTokenLink('Soba setup', SETUP_RIGHTS);

/*
 * Looks at the account until it has every part, or until the person stops the command. So the person makes one token,
 * and starts the command once.
 */
async function connectToAccount(
  token: string,
  options: Pick<SetupOptions, 'address' | 'firstRetryMs'>,
): Promise<ServerContext> {
  try {
    const client = createCloudflareClient(token);

    const server = await retryUnavailable(
      async () => findTeamServer(client, options.address, TOKEN_LINK),
      options.firstRetryMs,
    );

    return { client, server };
  } catch (error) {
    if (!hasPerson() || !(error instanceof Error)) {
      throw error;
    }

    printFailure(error);
  }

  const nextToken = await askSecret(
    '\nPress Enter when it is done, and Soba looks again. Or paste another token, which does not show here. Ctrl+C ends the command: ',
  );

  return connectToAccount(nextToken || token, options);
}

async function findPeople(
  context: ServerContext,
  allow: readonly string[],
): Promise<AllowedPeople> {
  if (allow.length > 0) {
    return readAllowedPeople(allow);
  }

  const current = await findPeoplePolicy(context);

  if (current !== undefined) {
    // Somebody can add one in the dashboard.
    refusePublicDomain(current.people);

    return current.people;
  }

  if (!hasPerson()) {
    throw new Error('Say who may sign in, by email domain or address: --allow example.com');
  }

  const answer = await askPerson(
    'Who may sign in? Write an email domain, such as example.com, or addresses with a comma between them: ',
  );

  return readAllowedPeople(answer.split(','));
}

function printSteps({ server }: ServerContext, steps: readonly Step[]): void {
  const lines = steps.map(({ change }, index) => `  ${index + 1}. ${change}`);

  process.stderr.write(
    [
      `${server.address} in the Cloudflare account "${server.accountName}" gets:\n`,
      ...lines,
      '\nIt costs nothing up to 50 people in Zero Trust and 10 GB in R2. Cloudflare asks this account for money above that.',
      'Soba changes nothing else in the account, and deletes nothing.\n',
    ].join('\n'),
  );
}

async function confirmSteps(): Promise<boolean> {
  if (!hasPerson()) {
    throw new Error('Nothing is changed yet. To make this, run the command again with --yes.');
  }

  const answer = await askPerson('Make this now? (y/N) ');

  return /^y(?:es)?$/iu.test(answer);
}

async function runSteps(steps: readonly Step[], firstRetryMs: number): Promise<void> {
  await pMap(
    steps,
    async ({ run }, index) => {
      await retryUnavailable(run, firstRetryMs);
      process.stderr.write(`Step ${index + 1} of ${steps.length} is done.\n`);
    },
    // Each step needs the ones before it. The hosts come after the application that guards them.
    { concurrency: 1 },
  );
}

// Makes the server of a team, or what an earlier run did not reach.
export async function setUpServer(options: SetupOptions): Promise<void> {
  const { address, allow, config, firstRetryMs, folder, isConfirmed, printsSecret, timeLimitMs } =
    options;

  // A wrong word of the person stops the command before it asks for a token.
  readHost(address);

  if (allow.length > 0) {
    readAllowedPeople(allow);
  }

  const context = await connectToAccount(await readApiToken(TOKEN_LINK), options);
  const { server } = context;
  const people = await retryUnavailable(async () => findPeople(context, allow), firstRetryMs);

  const delivery = {
    mayPrint: hasPerson() || printsSecret,
    mayReplace: hasPerson() && !isConfirmed,
    usesGitHub: !printsSecret,
  };

  const steps = await retryUnavailable(
    async () => listSetupSteps(context, { config, delivery, folder, people }),
    firstRetryMs,
  );

  if (steps.length === 0) {
    process.stderr.write(`Nothing to change at ${server.address}.\n`);
  } else {
    printSteps(context, steps);

    if (!isConfirmed && !(await confirmSteps())) {
      process.stderr.write('Nothing is changed.\n');

      return;
    }

    await runSteps(steps, firstRetryMs);
  }

  process.stderr.write('Checking that both hostnames let in nobody without a sign-in.\n');
  await checkServer(context, timeLimitMs);

  process.stderr.write(
    [
      '\nSend this address to your team. Each person whom the policy names can sign in there.',
      `To share your git branch, run: ${config.commands.publish}`,
      `To give the server each new version by itself, add one workflow: ${UPDATE_GUIDE}`,
      'The API token did its work. You can delete it at Cloudflare.\n',
    ].join('\n'),
  );
}
