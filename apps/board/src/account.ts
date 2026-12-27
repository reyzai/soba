import type { Account } from '#server/account.ts';

import { ACCOUNT } from '#server/account.ts';

import { readJson } from './screens.ts';

// Null when it did not load.
export async function readAccount(): Promise<Account | null> {
  return readJson('/api/account', ACCOUNT).catch(() => null);
}
