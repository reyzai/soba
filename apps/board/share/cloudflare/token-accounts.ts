import type { CloudflareClient } from './client.ts';

import { callCloudflare } from './call-cloudflare.ts';
import { MissingRightError } from './missing-right-error.ts';

const PAGE_SIZE = 50;

export interface Account {
  readonly id: string;
  readonly name: string;
}

async function listWithRight(list: () => Promise<Account[]>): Promise<Account[]> {
  try {
    return await callCloudflare('Zone Read', list);
  } catch (error) {
    if (error instanceof MissingRightError) {
      return [];
    }

    throw error;
  }
}

/*
 * The accounts that the token belongs to, as far as Cloudflare says so. The list of accounts can be empty, because
 * Cloudflare names no right for it. Then each domain names its account.
 */
export async function listTokenAccounts(client: CloudflareClient): Promise<Account[]> {
  const accounts = await listWithRight(async () => Array.fromAsync(client.accounts.list()));

  if (accounts.length > 0) {
    return accounts;
  }

  return listWithRight(async () => {
    // One page is enough for the names, and an account can have thousands of domains.
    const { result } = await client.zones.list({ per_page: PAGE_SIZE });
    const names = new Map(result.map(({ account }) => [account.id ?? '', account.name ?? '']));

    return [...names].map(([id, name]) => ({ id, name }));
  });
}
