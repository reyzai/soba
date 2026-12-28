import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { callCloudflare, findObject } from './call-cloudflare.ts';
import { findWorker } from './deployed-worker.ts';

const RIGHT = 'Workers R2 Storage Write';

async function hasBucket({ client, server }: ServerContext): Promise<boolean> {
  const bucket = await findObject(RIGHT, async () =>
    client.r2.buckets.get(server.name, { account_id: server.accountId }),
  );

  return bucket !== undefined;
}

// A bucket with an address of its own gives each file to a stranger, past Access.
export async function refusePublicBucket(
  { client, server }: ServerContext,
  bucket: string,
): Promise<void> {
  const params = { account_id: server.accountId };

  const addresses = await findObject('Workers R2 Storage Read', async () =>
    Promise.all([
      client.r2.buckets.domains.managed.list(bucket, params),
      client.r2.buckets.domains.custom.list(bucket, params),
    ]),
  );

  if (addresses === undefined) {
    return;
  }

  const [{ enabled }, { domains }] = addresses;

  if (enabled || domains.some((domain) => domain.enabled)) {
    throw new Error(
      `The R2 bucket ${bucket} is public. Turn its public access off in the dashboard, and run the command again.`,
    );
  }
}

// The bucket belongs to the server when its Worker reads it, or when nobody used it yet.
async function refuseForeignBucket(context: ServerContext): Promise<void> {
  const { client, server } = context;
  const worker = await findWorker(context);

  if (worker?.bucket === server.name) {
    return;
  }

  const objects = await callCloudflare(RIGHT, async () =>
    client.r2.buckets.objects.list(server.name, { account_id: server.accountId, per_page: 1 }),
  );

  if (objects.result.length > 0) {
    throw new Error(
      `The R2 bucket ${server.name} is there already, with files that are not from this server, so Soba does not touch it. Delete it, or choose another host.`,
    );
  }
}

export async function findBucketStep(context: ServerContext): Promise<Step | undefined> {
  const { client, server } = context;

  if (await hasBucket(context)) {
    await refuseForeignBucket(context);

    return undefined;
  }

  return {
    change: `The R2 bucket ${server.name} for the pages, with no public address.`,
    run: async () => {
      if (await hasBucket(context)) {
        return;
      }

      await callCloudflare(RIGHT, async () =>
        client.r2.buckets.create({ account_id: server.accountId, name: server.name }),
      );
    },
  };
}
