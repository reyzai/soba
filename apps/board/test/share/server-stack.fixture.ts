import path from 'node:path';
import { createTestHarness, experimental_readRawConfig } from 'wrangler';

import { AccessEdge } from './access-edge.fixture.ts';

const PACKAGE = path.resolve(import.meta.dirname, '../..');

export interface ServerStack {
  readonly close: () => Promise<void>;
  readonly edge: AccessEdge;
}

// The real Worker in the local runtime, behind Access.
export async function startServerStack(): Promise<ServerStack> {
  const { rawConfig } = experimental_readRawConfig({
    config: path.join(PACKAGE, 'wrangler.jsonc'),
  });

  const { env: _environments, ...config } = rawConfig;
  const harness = createTestHarness();

  const edge = await AccessEdge.start(async (address) => {
    await harness.update({
      root: PACKAGE,

      workers: [
        {
          config: {
            ...config,
            // The test needs no build of the client, so a page of the tests stands in for it.
            assets: { ...config.assets, directory: './test/client' },
            vars: {
              ...config.vars,
              ACCESS_TEAM_DOMAIN: address,
              BOARD_ORIGIN: address,
            },
          },
        },
      ],
    });

    await harness.listen();

    return harness;
  });

  return {
    close: async () => {
      await harness.close();
      await edge.close();
    },
    edge,
  };
}
