import { z } from 'zod';

import type { DashboardSettings } from './dashboard-settings.ts';
import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { findApplication } from './access-application.ts';
import { findObject } from './call-cloudflare.ts';
import { DASHBOARD_SETTINGS } from './dashboard-settings.ts';
import { deployWorker, hashDeployment } from './deployment.ts';

const RIGHT = 'Workers Scripts Write';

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
  readonly bucket: string | undefined;
  readonly settings: DashboardSettings;
  // The hash of what it runs.
  readonly tag: string | undefined;
}

export interface WorkerTarget {
  // The settings of the team, as the Worker gets them.
  readonly config: string;
  readonly defaultBranch: string;
  readonly worker: string;
}

export async function findWorker(
  { client, server }: ServerContext,
  worker = server.name,
): Promise<DeployedWorker | undefined> {
  const answer = await findObject(RIGHT, async () =>
    client.workers.scripts.scriptAndVersionSettings.get(worker, { account_id: server.accountId }),
  );

  if (answer === undefined) {
    return undefined;
  }

  const { annotations, bindings } = SETTINGS.parse(answer);

  return {
    address: bindings.find(({ name }) => name === 'BOARD_ORIGIN')?.text,
    bucket: bindings.find(({ name }) => name === 'STORIES')?.bucket_name,
    settings: DASHBOARD_SETTINGS.parse(answer),
    tag: annotations?.['workers/tag'],
  };
}

export async function findWorkerStep(
  context: ServerContext,
  { config, defaultBranch, worker }: WorkerTarget,
): Promise<Step | undefined> {
  const { server } = context;
  const deployed = await findWorker(context, worker);

  if (deployed !== undefined && deployed.address !== server.address) {
    throw new Error(
      `The Worker "${worker}" is there already, and does not run the boards of ${server.address}, so Soba does not touch it. Choose another host.`,
    );
  }

  const deployment = {
    bucket: deployed?.bucket ?? server.name,
    config,
    defaultBranch,
    server,
    worker,
  };

  const application = await findApplication(context);

  if (application !== undefined && deployed?.tag !== undefined) {
    const tag = await hashDeployment({ ...deployment, audience: application.aud });

    if (deployed.tag === tag) {
      return undefined;
    }
  }

  return {
    change:
      deployed === undefined
        ? `The Worker "${worker}", which holds the boards. It has no address yet.`
        : `This version of Soba and your settings for the Worker "${worker}".`,
    run: async () => {
      const guard = await findApplication(context);

      if (guard === undefined) {
        throw new Error(
          `No Access application guards ${server.host} and ${server.pagesHost}. Run soba setup.`,
        );
      }

      const current = await findWorker(context, worker);

      await deployWorker(
        context.client.apiToken ?? '',
        { ...deployment, audience: guard.aud },
        current?.settings ?? {},
      );
    },
  };
}
