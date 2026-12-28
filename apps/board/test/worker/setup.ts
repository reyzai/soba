import { installWorkerNetwork } from '@soba/test-config/worker-network';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach } from 'vitest';

import { ACCESS_KEYS_URL, ALICE, readAccessKeys } from './access-token.ts';
import { send } from './worker-request.ts';

const network = installWorkerNetwork();

function answerAccessKeys(): void {
  network.use(http.get(ACCESS_KEYS_URL, async () => HttpResponse.json(await readAccessKeys())));
}

// The first request of a file loads the server and the keys of Access, and takes several times as long as the next
// one. So each file sends it here, before the clock of its first test starts.
answerAccessKeys();
await send(ALICE, '/api/account');

// The `beforeAll` of a test file sends requests too, and it runs before the first `beforeEach`.
beforeAll(answerAccessKeys);
beforeEach(answerAccessKeys);
