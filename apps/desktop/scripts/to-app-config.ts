import type { Config } from '@soba/config';

import { LOCAL_PORT } from '@soba/config';

interface AppServer {
  readonly address: string;
  readonly name: string;
}

interface AppConfig {
  readonly plugins: {
    readonly boards: {
      readonly servers: readonly AppServer[];
      readonly sizes: readonly { readonly label: string; readonly name: string }[];
    };
  };
}

// What the app takes from the settings of the team, as a part of the config of Tauri.
export function toAppConfig({ commands, name, server, viewports }: Config): AppConfig {
  const local = {
    address: `http://localhost:${LOCAL_PORT}`,
    name: 'This Mac',
    startCommand: commands.start,
  };

  return {
    plugins: {
      boards: {
        servers: server === undefined ? [local] : [{ ...server, name: server.name ?? name }, local],
        sizes: viewports.map(({ label, value }) => ({ label, name: value })),
      },
    },
  };
}
