import { z } from 'zod';

import type { DashboardSettings } from './dashboard-settings.ts';
import type { ServerContext } from './team-server.ts';

import { findObject } from './call-cloudflare.ts';
import { DASHBOARD_SETTINGS } from './dashboard-settings.ts';

const BINDING = z.object({
  bucket_name: z.string().optional(),
  name: z.string(),
  text: z.string().optional(),
});

const ANNOTATIONS = z.object({ 'workers/tag': z.string().optional() });

const SETTINGS = z.object({
  annotations: ANNOTATIONS.optional(),
  bindings: z.array(BINDING).default([]),
});

interface DeployedWorker {
  // The address of its boards. A Worker of something else has none.
  readonly address: string | undefined;
  // The audience tag of the Access application whose sign-in it takes.
  readonly audience: string | undefined;
  readonly bucket: string | undefined;
  readonly settings: DashboardSettings;
  // The hash of what it runs.
  readonly tag: string | undefined;
}

export async function findWorker(
  { client, server }: ServerContext,
  worker = server.name,
): Promise<DeployedWorker | undefined> {
  const answer = await findObject('Workers Scripts Write', async () =>
    client.workers.scripts.scriptAndVersionSettings.get(worker, { account_id: server.accountId }),
  );

  if (answer === undefined) {
    return undefined;
  }

  const { annotations, bindings } = SETTINGS.parse(answer);
  const values = new Map(bindings.map(({ name, text }) => [name, text]));

  return {
    address: values.get('BOARD_ORIGIN'),
    audience: values.get('ACCESS_AUDIENCE'),
    bucket: bindings.find(({ name }) => name === 'STORIES')?.bucket_name,
    settings: DASHBOARD_SETTINGS.parse(answer),
    tag: annotations?.['workers/tag'],
  };
}
