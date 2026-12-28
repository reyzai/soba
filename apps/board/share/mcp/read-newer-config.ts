import type { ConfigFile } from '#share/config-file.ts';

import { readConfigFile } from '#share/config-file.ts';

// The settings for an agent. The Mac app starts the MCP server of its own version, and the package of the project can be
// newer. The person who changes the settings runs another command, which refuses a typing error.
export async function readNewerConfig(): Promise<ConfigFile> {
  return readConfigFile(undefined, {
    warn: (warning) => {
      process.stderr.write(`${warning}\n`);
    },
  });
}
