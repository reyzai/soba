import type { ClientConfig } from '@soba/config';

import { CLIENT_CONFIG, CONFIG_FILE, PROJECT_ID } from '@soba/config';

import { BOARD_NAME } from '#server/board-name.ts';
import { readConfig } from '#server/deployed-config.ts';
import { ProjectStore } from '#server/project-store.ts';
import { toBoardName } from '#server/version-path.ts';

// The Worker holds the settings in memory. The icons of a thousand pages fit in.
const MAX_CONFIG_BYTES = 65_536;

async function readPublishedConfig(env: Env, boardName: string): Promise<ClientConfig | null> {
  const key = await env.BOARDS.getByName(boardName).findCurrentFileKey(CONFIG_FILE);
  const file = key === undefined ? null : await env.STORIES.get(key);

  if (file === null) {
    return null;
  }

  if (file.size > MAX_CONFIG_BYTES) {
    await file.body.cancel();

    return null;
  }

  const config = CLIENT_CONFIG.safeParse(await file.json().catch(() => null));

  return config.data ?? null;
}

/*
 * The languages, sizes and icons that a board was published with, which say how its own pages look. They come from a client, so the page takes the ones of the
 * server in place of a file that is missing, wrong or too large.
 */
export async function readBoardConfig(env: Env, address: URL): Promise<ClientConfig> {
  const projects = new ProjectStore(env);
  const requested = BOARD_NAME.safeParse(toBoardName(address.searchParams.get('board') ?? ''));
  const { data: projectId } = PROJECT_ID.safeParse(address.searchParams.get('project'));

  const board =
    requested.data ??
    (projectId === undefined ? env.BASELINE_BOARD : await projects.findFirstBoard(projectId));

  const [published, project] = await Promise.all([
    readPublishedConfig(env, board),
    projects.readSettings(board),
  ]);

  return { ...(published ?? CLIENT_CONFIG.parse(await readConfig(env))), ...project };
}
