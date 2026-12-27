import { checkServer } from './cloudflare/check-server.ts';
import { createCloudflareClient } from './cloudflare/client.ts';
import { findHostsStep, findHostWorker } from './cloudflare/hosts.ts';
import { readApiToken } from './cloudflare/read-api-token.ts';
import { DEPLOY_RIGHTS } from './cloudflare/rights.ts';
import { findTeamServer } from './cloudflare/team-server.ts';
import { findWorkerStep } from './cloudflare/worker.ts';
import { retryUnavailable } from './retry-unavailable.ts';

interface DeployOptions {
  readonly address: string;
  // The settings of the team, as its file has them.
  readonly config: string;
  readonly defaultBranch: string;
  // The first wait before the command asks Cloudflare again after no answer.
  readonly firstRetryMs: number;
  // How long the command waits for a right answer of both hosts.
  readonly timeLimitMs: number;
}

// Brings this version and the settings to a server that is there. It asks nothing, so CI can run it.
export async function deployServer({
  address,
  config,
  defaultBranch,
  firstRetryMs,
  timeLimitMs,
}: DeployOptions): Promise<void> {
  const client = createCloudflareClient(await readApiToken('Soba deploy', DEPLOY_RIGHTS));
  const server = await retryUnavailable(async () => findTeamServer(client, address), firstRetryMs);
  const context = { client, server };

  const worker = await retryUnavailable(
    async () => (await findHostWorker(context)) ?? server.name,
    firstRetryMs,
  );

  const deployment = await retryUnavailable(
    async () => findWorkerStep(context, { config, defaultBranch, worker }),
    firstRetryMs,
  );

  if (deployment === undefined) {
    process.stderr.write(`${address} has this version and your settings already.\n`);
  } else {
    process.stderr.write(`Deploying the Worker "${worker}" for ${address}.\n`);
    await retryUnavailable(deployment.run, firstRetryMs);
  }

  const hosts = await retryUnavailable(async () => findHostsStep(context, worker), firstRetryMs);

  if (hosts !== undefined) {
    await retryUnavailable(hosts.run, firstRetryMs);
  }

  await checkServer(context, timeLimitMs);
  process.stderr.write(`The server is ready: ${address}\n`);
}
