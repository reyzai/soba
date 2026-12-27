import { installWorkerNetwork } from '@soba/test-config/worker-network';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach } from 'vitest';

import { ACCESS_KEYS_URL, readAccessKeys } from './access-token.ts';

const network = installWorkerNetwork();

// The first request of a file loads the server, which takes most of the time of that request. So each file
// loads it here, before the clock of its first test starts.
await import('#src/server.ts');

function answerAccessKeys(): void {
  network.use(http.get(ACCESS_KEYS_URL, async () => HttpResponse.json(await readAccessKeys())));
}

// The `beforeAll` of a test file sends requests too, and it runs before the first `beforeEach`.
beforeAll(answerAccessKeys);
beforeEach(answerAccessKeys);
