import type { CloudflareClient } from './client.ts';

import { callCloudflare } from './call-cloudflare.ts';

// A domain at Cloudflare.
export interface Zone {
  readonly accountId: string;
  readonly accountName: string;
  readonly id: string;
  readonly name: string;
  // The two that Cloudflare gave it.
  readonly nameservers: readonly string[];
  readonly status: string | undefined;
}

// The longest name wins, because a part of a domain can be a zone of its own.
export async function findZone(client: CloudflareClient, host: string): Promise<Zone | undefined> {
  const labels = host.split('.');
  const names = labels.slice(1).map((_label, index) => labels.slice(index).join('.'));

  const zones = await callCloudflare('Zone Read', async () =>
    Promise.all(names.map(async (name) => Array.fromAsync(client.zones.list({ name })))),
  );

  const found = zones.flat();
  const zone = found.find(({ status }) => status === 'active') ?? found[0];

  return (
    zone && {
      accountId: zone.account.id ?? '',
      accountName: zone.account.name ?? '',
      id: zone.id,
      name: zone.name,
      nameservers: zone.name_servers,
      status: zone.status,
    }
  );
}
