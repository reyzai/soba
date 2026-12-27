import type { JWTPayload } from 'jose';

import { afterEach, expect, it, vi } from 'vitest';

import { ALICE, CI } from './access-token.ts';
import { send } from './worker-request.ts';

const FORBIDDEN = 403;
const NOW = new Date('2026-12-27T10:00:00.000Z');

// `signAccessToken` gives a token that holds for one hour.
const IN_ONE_HOUR = '2026-12-27T11:00:00.000Z';

async function readAccount(claims: JWTPayload): Promise<Response> {
  return send(claims, '/api/account');
}

afterEach(() => {
  vi.useRealTimers();
});

it('gives a person their own name and email address and the end of their sign-in, and no more', async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });

  const response = await readAccount({ ...ALICE, country: 'TR', identity_nonce: 'nonce' });

  expect(await response.json()).toStrictEqual({
    email: ALICE.email,
    expiresAt: IN_ONE_HOUR,
    name: ALICE.custom.name,
  });
});

it('lets no cache keep the answer', async () => {
  const response = await readAccount(ALICE);

  expect(response.headers.get('cache-control')).toBe('no-store');
});

it('has no account for CI', async () => {
  const response = await readAccount(CI);

  expect(response.status).toBe(FORBIDDEN);
});
