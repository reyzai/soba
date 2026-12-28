import type { CloudflareClient } from './client.ts';
import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { callCloudflare, findObject } from './call-cloudflare.ts';

const RIGHT = 'Workers Scripts Write';

const LONGEST_LABEL = 63;
const ID_LENGTH = 6;

// Cloudflare takes no Worker without this subdomain, also when the Worker has no address there.
export async function hasSubdomain(client: CloudflareClient, accountId: string): Promise<boolean> {
  const answer = await findObject(RIGHT, async () =>
    client.workers.subdomains.get({ account_id: accountId }),
  );

  return answer !== undefined;
}

export async function refuseMissingSubdomain({ client, server }: ServerContext): Promise<void> {
  if (!(await hasSubdomain(client, server.accountId))) {
    throw new Error(
      'This Cloudflare account has no workers.dev subdomain yet, and Cloudflare takes no Worker without one. Open "Workers & Pages" in the dashboard once, which makes the subdomain, and run the command again: https://dash.cloudflare.com/?to=/:account/workers-and-pages',
    );
  }
}

// Each account of Cloudflare needs another name, so a part of its ID stands in this one.
function toSubdomain({ accountId, zoneName }: ServerContext['server']): string {
  const end = `-${accountId.slice(0, ID_LENGTH)}`;

  return `${zoneName.replaceAll('.', '-').slice(0, LONGEST_LABEL - end.length)}${end}`;
}

export async function findSubdomainStep({
  client,
  server,
}: ServerContext): Promise<Step | undefined> {
  if (await hasSubdomain(client, server.accountId)) {
    return undefined;
  }

  const subdomain = toSubdomain(server);

  return {
    change: `The workers.dev subdomain "${subdomain}" for the account. Cloudflare takes no Worker without one. The server has no address there, and you can change the name later.`,
    run: async () => {
      if (await hasSubdomain(client, server.accountId)) {
        return;
      }

      await callCloudflare(RIGHT, async () =>
        client.workers.subdomains.update({ account_id: server.accountId, subdomain }),
      );
    },
  };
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
