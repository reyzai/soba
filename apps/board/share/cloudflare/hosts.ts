import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { checkGuard } from './access-application.ts';
import { callCloudflare } from './call-cloudflare.ts';
import { refuseWorkerRoutes } from './worker-routes.ts';

const RIGHT = 'Workers Scripts Write';

// Cloudflare refuses a Worker beside a record of one of these types.
const RECORD_TYPES = new Set(['A', 'AAAA', 'CNAME', 'NS']);

// The hosts that no Worker has yet. It refuses a host of another Worker.
async function listFreeHosts({ client, server }: ServerContext, worker: string): Promise<string[]> {
  // The board comes last, so it never shows without its pages.
  const hosts = [server.pagesHost, server.host];

  const domains = await callCloudflare(RIGHT, async () =>
    Array.fromAsync(client.workers.domains.list({ account_id: server.accountId })),
  );

  const owners = new Map(domains.map(({ hostname, service }) => [hostname, service]));

  for (const host of hosts) {
    const owner = owners.get(host);

    if (owner !== undefined && owner !== worker) {
      throw new Error(
        `${host} belongs to the Worker "${owner}", so Soba does not touch it. Choose another host.`,
      );
    }
  }

  return hosts.filter((host) => !owners.has(host));
}

// The name of the Worker that has the host.
export async function findHostWorker({
  client,
  server,
}: ServerContext): Promise<string | undefined> {
  const domains = await callCloudflare(RIGHT, async () =>
    Array.fromAsync(
      client.workers.domains.list({ account_id: server.accountId, hostname: server.host }),
    ),
  );

  return domains.find(({ hostname }) => hostname === server.host)?.service;
}

// Another website or a mail server can already have the name.
export async function refuseTakenHosts(context: ServerContext, worker: string): Promise<void> {
  const { client, server } = context;
  const hosts = await listFreeHosts(context, worker);

  const records = await callCloudflare('DNS Read', async () =>
    Promise.all(
      hosts.map(async (host) =>
        Array.fromAsync(client.dns.records.list({ name: { exact: host }, zone_id: server.zoneId })),
      ),
    ),
  );

  const taken = records.flat().find(({ type }) => RECORD_TYPES.has(type));

  if (taken !== undefined) {
    throw new Error(
      `${taken.name} is in use: the zone ${server.zoneName} has a DNS record of the type ${taken.type} for it. Soba does not touch it. Delete the record, or choose another host.`,
    );
  }
}

async function attachHost(
  { client, server }: ServerContext,
  worker: string,
  hostname: string,
): Promise<void> {
  await callCloudflare(RIGHT, async () =>
    client.workers.domains.update({
      account_id: server.accountId,
      hostname,
      service: worker,
      zone_id: server.zoneId,
      zone_name: server.zoneName,
    }),
  );
}

export async function findHostsStep(
  context: ServerContext,
  worker: string,
): Promise<Step | undefined> {
  const { server } = context;
  const hosts = await listFreeHosts(context, worker);

  if (hosts.length === 0) {
    return undefined;
  }

  return {
    change: `The ${hosts.length === 1 ? 'hostname' : 'hostnames'} ${hosts.join(' and ')} for the Worker, with a DNS record and a certificate. Everybody can read a hostname in the public certificate logs.`,
    run: async () => {
      await checkGuard(context);
      await refuseWorkerRoutes(context, worker);

      const freeHosts = new Set(await listFreeHosts(context, worker));

      if (freeHosts.has(server.pagesHost)) {
        await attachHost(context, worker, server.pagesHost);
      }

      if (freeHosts.has(server.host)) {
        await attachHost(context, worker, server.host);
      }
    },
  };
}
