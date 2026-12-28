import { z } from 'zod';

import type { ServerClientOptions } from './server-client.ts';

import { ServerClient } from './server-client.ts';

const SERVER = z.object({ defaultProject: z.string().nullable().optional() });

/*
 * The ID that stands before the names of the boards of a project. Null for the default project of the server.
 * A server that knows no projects would mix the boards of two repositories, so nothing goes to it.
 */
export async function findBoardProject(
  { address, headers }: ServerClientOptions,
  project: string | undefined,
): Promise<string | null> {
  if (project === undefined) {
    return null;
  }

  const server = new ServerClient({ address, headers });
  const { defaultProject } = await server.readJson('/api/server', SERVER);

  if (defaultProject === undefined) {
    throw new Error(
      `${address} runs an older Soba, which knows no projects. Deploy the newest one, and try again.`,
    );
  }

  if (defaultProject === null) {
    throw new Error(
      `The settings of ${address} name no project, so the project of its first boards is not known. Set \`project\` in the soba.config.json that the server is deployed with, and deploy it again.`,
    );
  }

  return project === defaultProject ? null : project;
}
