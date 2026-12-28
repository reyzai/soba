import type { Config } from '@soba/config';

import { CONFIG_FILE } from '@soba/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { AllowedPeople } from './cloudflare/allowed-people.ts';
import type { DeliveryOptions } from './cloudflare/service-token.ts';
import type { Step } from './cloudflare/step.ts';
import type { ServerContext } from './cloudflare/team-server.ts';

import { findApplicationStep } from './cloudflare/access-application.ts';
import { findPeoplePolicyStep } from './cloudflare/access-policies.ts';
import { findBucketStep } from './cloudflare/bucket.ts';
import { checkDefaultProject } from './cloudflare/default-project.ts';
import { findWorker } from './cloudflare/deployed-worker.ts';
import { findHostsStep, findHostWorker, refuseTakenHosts } from './cloudflare/hosts.ts';
import { findLoginMethodStep } from './cloudflare/login-method.ts';
import { addServerAddress, findServerConfigStep } from './cloudflare/server-config.ts';
import { listServiceTokenSteps } from './cloudflare/service-token.ts';
import { refuseWorkerRoutes } from './cloudflare/worker-routes.ts';
import { findWorkerStep } from './cloudflare/worker.ts';
import { refuseMissingSubdomain } from './cloudflare/workers-dev.ts';

interface SetupTarget {
  readonly config: Config;
  readonly delivery: DeliveryOptions;
  // The folder of the settings.
  readonly folder: string;
  readonly people: AllowedPeople;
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

// What the account and the project still miss, in the order in which it is made.
export async function listSetupSteps(
  context: ServerContext,
  { config, delivery, folder, people }: SetupTarget,
): Promise<Step[]> {
  const { address, name } = context.server;

  await refuseMissingSubdomain(context);
  await refuseServerMadeByHand(context);
  await refuseTakenHosts(context, name);
  await refuseWorkerRoutes(context);
  await checkDefaultProject(context, name, config.project);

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
