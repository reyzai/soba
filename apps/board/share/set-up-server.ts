import type { Config } from '@soba/config';

import { CONFIG_FILE } from '@soba/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import pMap from 'p-map';

import type { AllowedPeople } from './cloudflare/allowed-people.ts';
import type { DeliveryOptions } from './cloudflare/service-token.ts';
import type { Step } from './cloudflare/step.ts';
import type { ServerContext } from './cloudflare/team-server.ts';

import { findApplicationStep } from './cloudflare/access-application.ts';
import { findPeoplePolicy, findPeoplePolicyStep } from './cloudflare/access-policies.ts';
import { readAllowedPeople } from './cloudflare/allowed-people.ts';
import { findBucketStep } from './cloudflare/bucket.ts';
import { checkServer } from './cloudflare/check-server.ts';
import { createCloudflareClient } from './cloudflare/client.ts';
import { findHostsStep, findHostWorker, refuseTakenHosts } from './cloudflare/hosts.ts';
import { findLoginMethodStep } from './cloudflare/login-method.ts';
import { readApiToken } from './cloudflare/read-api-token.ts';
import { SETUP_RIGHTS } from './cloudflare/rights.ts';
import { addServerAddress, findServerConfigStep } from './cloudflare/server-config.ts';
import { listServiceTokenSteps } from './cloudflare/service-token.ts';
import { findTeamServer, readHost } from './cloudflare/team-server.ts';
import { findWorker, findWorkerStep } from './cloudflare/worker.ts';
import { retryUnavailable } from './retry-unavailable.ts';
import { askPerson, hasPerson } from './terminal.ts';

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

interface Plan {
  readonly context: ServerContext;
  readonly delivery: DeliveryOptions;
  readonly options: SetupOptions;
  readonly people: AllowedPeople;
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

// A team that made its server by hand gave other names to its objects.
async function refuseServerMadeByHand(context: ServerContext): Promise<void> {
  const { server } = context;
  const worker = await findHostWorker(context);

  if (worker === undefined || worker === server.name) {
    return;
  }

  const deployed = await findWorker(context, worker);

  if (deployed?.address === server.address) {
    throw new Error(
      `${server.address} is a server of Soba already, in the Worker "${worker}". To bring this version to it, run soba deploy.`,
    );
  }
}

async function listSteps({ context, delivery, options, people }: Plan): Promise<Step[]> {
  const { config, folder } = options;
  const { address, name } = context.server;

  await refuseServerMadeByHand(context);
  await refuseTakenHosts(context, name);

  const settings = await readFile(path.join(folder, CONFIG_FILE), 'utf-8');

  const target = {
    config: addServerAddress(settings, address),
    defaultBranch: config.defaultBranch,
    worker: name,
  };

  const steps = await Promise.all([
    findLoginMethodStep(context),
    findPeoplePolicyStep(context, people),
    findApplicationStep(context),
    findBucketStep(context),
    findWorkerStep(context, target),
    findHostsStep(context, name),
    listServiceTokenSteps(context, delivery),
    findServerConfigStep(folder, address),
  ]);

  return steps.flatMap((step) => step ?? []);
}

function printSteps({ server }: ServerContext, steps: readonly Step[]): void {
  const lines = steps.map(({ change }, index) => `  ${index + 1}. ${change}`);

  process.stderr.write(
    [
      `${server.address} in the Cloudflare account "${server.accountName}" gets:\n`,
      ...lines,
      '\nSoba changes nothing else in the account, and deletes nothing.\n',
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
  const { address, allow, config, firstRetryMs, isConfirmed, printsSecret, timeLimitMs } = options;

  // A wrong word of the person stops the command before it asks for a token.
  readHost(address);

  if (allow.length > 0) {
    readAllowedPeople(allow);
  }

  const client = createCloudflareClient(await readApiToken('Soba setup', SETUP_RIGHTS));
  const server = await retryUnavailable(async () => findTeamServer(client, address), firstRetryMs);
  const context = { client, server };
  const people = await retryUnavailable(async () => findPeople(context, allow), firstRetryMs);
  const delivery = { mayPrint: hasPerson() || printsSecret, usesGitHub: !printsSecret };

  const steps = await retryUnavailable(
    async () => listSteps({ context, delivery, options, people }),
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
      `\nThe server is ready: ${server.address}`,
      'Send this address to your team. Each person whom the policy names can sign in there.',
      `To share your git branch, run: ${config.commands.publish}`,
      'The API token did its work. You can delete it at Cloudflare.\n',
    ].join('\n'),
  );
}
