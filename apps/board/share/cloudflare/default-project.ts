import { CONFIG_FILE, SOBA_COMMAND } from '@soba/config';

import type { ServerContext } from './team-server.ts';

import { findObject } from './call-cloudflare.ts';

// The first publish writes it, and nothing changes it after that.
const DEFAULT_PROJECT = 'default-project';

async function findDefaultProject(
  { client, server }: ServerContext,
  bucket: string,
): Promise<string | undefined> {
  const page = await findObject('Workers R2 Storage Read', async () =>
    client.r2.buckets.objects.list(bucket, {
      account_id: server.accountId,
      prefix: DEFAULT_PROJECT,
    }),
  );

  return page?.result.find(({ key }) => key === DEFAULT_PROJECT)?.custom_metadata?.['id'];
}

// The settings of the server are those of its default project. Those of another one would change its board.
export async function checkDefaultProject(
  context: ServerContext,
  bucket: string,
  project: string | undefined,
): Promise<void> {
  const { address } = context.server;
  const defaultProject = await findDefaultProject(context, bucket);

  if (project === undefined) {
    process.stderr.write(
      `${CONFIG_FILE} names no \`project\`. Add one, such as "project": "shop", before a second repository uses this server.\n`,
    );

    return;
  }

  if (defaultProject === undefined) {
    process.stderr.write(
      `${address} has no fixed default project yet. Its boards belong to the project "${project}", and the next publish fixes that.\n`,
    );

    return;
  }

  if (defaultProject !== project) {
    throw new Error(
      `${address} is the server of the project "${defaultProject}", and ${CONFIG_FILE} names "${project}". Run this command in the repository of "${defaultProject}". The project "${project}" needs only ${SOBA_COMMAND} share or ${SOBA_COMMAND} publish.`,
    );
  }
}
