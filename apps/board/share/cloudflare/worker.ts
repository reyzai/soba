import { SOBA_COMMAND } from '@soba/config';

import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { findApplication } from './access-application.ts';
import { findWorker } from './deployed-worker.ts';
import { deployWorker, hashDeployment } from './deployment.ts';
import { closeAddresses, hasOpenAddress } from './workers-dev.ts';

export interface WorkerTarget {
  // The settings of the team, as the Worker gets them.
  readonly config: string;
  readonly defaultBranch: string;
  readonly worker: string;
}

// The Worker runs this version already, and still a person can turn on an address that Access does not guard.
async function findAddressStep(context: ServerContext, worker: string): Promise<Step | undefined> {
  if (!(await hasOpenAddress(context, worker))) {
    return undefined;
  }

  return {
    change: `No more addresses on workers.dev for the Worker "${worker}", because Access does not guard them.`,
    run: async () => closeAddresses(context, worker),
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
      return findAddressStep(context, worker);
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
          `No Access application guards ${server.host} and ${server.pagesHost}. Run ${SOBA_COMMAND} setup.`,
        );
      }

      const current = await findWorker(context, worker);

      await deployWorker(
        context.client.apiToken ?? '',
        { ...deployment, audience: guard.aud },
        current?.settings ?? {},
      );

      await closeAddresses(context, worker);
    },
  };
}
