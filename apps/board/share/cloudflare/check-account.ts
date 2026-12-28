import type { ServerContext } from './team-server.ts';

import { refuseOpenApplications } from './access-application.ts';
import { refusePublicBucket } from './bucket.ts';
import { checkDefaultProject } from './default-project.ts';
import { refuseWorkerRoutes } from './worker-routes.ts';
import { refuseMissingSubdomain } from './workers-dev.ts';

interface AccountTarget {
  readonly bucket: string;
  // The project of the settings.
  readonly project: string | undefined;
  readonly worker: string;
}

// What stops `soba setup` and `soba deploy` alike, before the first change. So neither one misses a check of the other.
export async function checkAccount(
  context: ServerContext,
  { bucket, project, worker }: AccountTarget,
): Promise<void> {
  await refuseMissingSubdomain(context);
  await refuseWorkerRoutes(context, worker);
  await refuseOpenApplications(context);
  await refusePublicBucket(context, bucket);
  await checkDefaultProject(context, bucket, project);
}
