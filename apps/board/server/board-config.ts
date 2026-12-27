import type { ClientConfig } from '@soba/config';

import { CLIENT_CONFIG, CONFIG_FILE } from '@soba/config';

import { BOARD_NAME } from '#server/board-name.ts';
import { readConfig } from '#server/deployed-config.ts';
import { toProjectName } from '#server/project.ts';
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
 * The settings that a board was published with. They come from a client, so the page takes the ones of the
 * server in place of a file that is missing, wrong or too large.
 */
export async function readBoardConfig(env: Env, address: URL): Promise<ClientConfig> {
  const requested = BOARD_NAME.safeParse(toBoardName(address.searchParams.get('board') ?? ''));

  const published = await readPublishedConfig(env, requested.data ?? env.BASELINE_BOARD);
  const config = published ?? CLIENT_CONFIG.parse(await readConfig(env));

  return { ...config, name: toProjectName(config.name) };
}
