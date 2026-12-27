import { installWorkerNetwork } from '@soba/test-config/worker-network';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach } from 'vitest';

import { ACCESS_KEYS_URL, readAccessKeys } from './access-token.ts';

const network = installWorkerNetwork();

function answerAccessKeys(): void {
  network.use(http.get(ACCESS_KEYS_URL, async () => HttpResponse.json(await readAccessKeys())));
}

// The `beforeAll` of a test file sends requests too, and it runs before the first `beforeEach`.
beforeAll(answerAccessKeys);
beforeEach(answerAccessKeys);
