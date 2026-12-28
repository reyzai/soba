import path from 'node:path';
import { createTestHarness, experimental_readRawConfig } from 'wrangler';

import { AccessEdge } from './access-edge.fixture.ts';

const PACKAGE = path.resolve(import.meta.dirname, '../..');

export interface ServerStack {
  readonly close: () => Promise<void>;
  // Deploys the server again, with the client and the settings in this folder. It keeps its boards.
  readonly deploy: (client: string) => Promise<void>;
  readonly edge: AccessEdge;
}

// The real Worker in the local runtime, behind Access.
export async function startServerStack(firstClient = './test/client'): Promise<ServerStack> {
  const { rawConfig } = experimental_readRawConfig({
    config: path.join(PACKAGE, 'wrangler.jsonc'),
  });

  const { env: _environments, ...config } = rawConfig;
  const harness = createTestHarness();

  async function deployWorker(address: string, client: string): Promise<void> {
    await harness.update({
      root: PACKAGE,

      workers: [
        {
          config: {
            ...config,
            // The test needs no build of the client, so a page of the tests stands in for it.
            assets: { ...config.assets, directory: client },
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
  }

  const edge = await AccessEdge.start(async (address) => {
    await deployWorker(address, firstClient);

    return harness;
  });

  return {
    close: async () => {
      await harness.close();
      await edge.close();
    },
    deploy: async (client) => {
      await deployWorker(edge.address, client);
    },
    edge,
  };
}
