import type { Config } from '@soba/config';

import { CONFIG_FILE, parseConfig } from '@soba/config';

export async function readClientFile({ BOARD_ORIGIN, CLIENT }: Env, path: string): Promise<string> {
  const file = await CLIENT.fetch(new URL(path, BOARD_ORIGIN));

  return file.text();
}

// The settings that the server was deployed with. A project publishes its own.
export async function readConfig(env: Env): Promise<Config> {
  return parseConfig(await readClientFile(env, `/${CONFIG_FILE}`));
}
