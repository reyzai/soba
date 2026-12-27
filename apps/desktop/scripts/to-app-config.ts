import type { Config } from '@soba/config';

import { LOCAL_PORT } from '@soba/config';

interface AppConfig {
  readonly plugins: {
    readonly boards: {
      readonly sizes: readonly { readonly label: string; readonly name: string }[];
      readonly thisMac: {
        readonly address: string;
        readonly name: string;
        readonly startCommand: string;
      };
    };
  };
}

// What the app takes from the settings of the team, as a part of the config of Tauri. Each person adds the
// server of the team in the app.
export function toAppConfig({ commands, viewports }: Config): AppConfig {
  return {
    plugins: {
      boards: {
        sizes: viewports.map(({ label, value }) => ({ label, name: value })),
        thisMac: {
          address: `http://localhost:${LOCAL_PORT}`,
          name: 'This Mac',
          startCommand: commands.start,
        },
      },
    },
  };
}
