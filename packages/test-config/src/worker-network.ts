import { setupNetwork } from '@msw/cloudflare';
import { afterAll, afterEach } from 'vitest';

type WorkerNetwork = ReturnType<typeof setupNetwork>;

/*
 * Answers every `fetch` of a workerd test file from MSW. Call it at module scope in a setup file:
 * an interceptor enabled later, in `beforeAll`, misses what `tracedFetch` captured. A test adds its
 * answers with `network.use`, and each test starts with none.
 */
export function installWorkerNetwork(): WorkerNetwork {
  const network = setupNetwork();

  // At its default MSW fails open, so a request with no handler would reach the real host.
  network.configure({ onUnhandledFrame: 'error' });
  network.enable();

  afterEach(() => {
    network.resetHandlers();
  });

  afterAll(() => {
    network.disable();
  });

  return network;
}
