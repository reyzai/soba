import type { ServerContext } from './team-server.ts';

import { callCloudflare, findObject } from './call-cloudflare.ts';

const RIGHT = 'Workers Scripts Write';

// Cloudflare takes no Worker without this subdomain, also when the Worker has no address there.
export async function refuseMissingSubdomain({ client, server }: ServerContext): Promise<void> {
  const answer = await findObject(RIGHT, async () =>
    client.workers.subdomains.get({ account_id: server.accountId }),
  );

  if (answer === undefined) {
    throw new Error(
      'This Cloudflare account has no workers.dev subdomain yet, and Cloudflare takes no Worker without one. Open "Workers & Pages" in the dashboard once, which makes the subdomain, and run the command again: https://dash.cloudflare.com/?to=/:account/workers-and-pages',
    );
  }
}

// Access guards the hostnames of the server, and none of the addresses on `workers.dev`.
export async function hasOpenAddress(
  { client, server }: ServerContext,
  worker: string,
): Promise<boolean> {
  const { enabled, previews_enabled: hasPreviews } = await callCloudflare(RIGHT, async () =>
    client.workers.scripts.subdomain.get(worker, { account_id: server.accountId }),
  );

  return enabled || hasPreviews;
}

export async function closeAddresses(context: ServerContext, worker: string): Promise<void> {
  if (!(await hasOpenAddress(context, worker))) {
    return;
  }

  const { client, server } = context;

  await callCloudflare(RIGHT, async () =>
    client.workers.scripts.subdomain.create(worker, {
      account_id: server.accountId,
      enabled: false,
      previews_enabled: false,
    }),
  );
}
