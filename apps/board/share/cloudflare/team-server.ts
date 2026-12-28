import type { CloudflareClient } from './client.ts';

import { callCloudflare } from './call-cloudflare.ts';

const LONGEST_NAME = 63;

// The server of a team at Cloudflare. Every name comes from its host, so a later run finds the same objects.
export interface TeamServer {
  readonly accountId: string;
  readonly accountName: string;
  readonly address: string;
  readonly host: string;
  // The Worker and the bucket have it.
  readonly name: string;
  readonly pagesHost: string;
  readonly teamDomain: string;
  // The objects of Access have it, because people read it when they sign in.
  readonly title: string;
  readonly zoneId: string;
  readonly zoneName: string;
}

// What the steps need to look at an account and to change it.
export interface ServerContext {
  readonly client: CloudflareClient;
  readonly server: TeamServer;
}

type Zone = Pick<TeamServer, 'accountId' | 'accountName' | 'zoneId' | 'zoneName'>;

// Only a server on this computer goes without TLS, or has a port.
export function readHost(address: string): string {
  const { hostname, port, protocol } = new URL(address);

  if (protocol !== 'https:' || port !== '' || !hostname.includes('.')) {
    throw new Error(
      `Give a hostname on a domain of your Cloudflare account, such as https://design.example.com. ${address} is none.`,
    );
  }

  return hostname;
}

function toWorkerName(host: string): string {
  return `soba-${host.replaceAll('.', '-')}`.slice(0, LONGEST_NAME).replace(/-+$/u, '');
}

// The longest name wins, because a part of a domain can be a zone of its own.
async function findZone(client: CloudflareClient, host: string): Promise<Zone> {
  const labels = host.split('.');
  const names = labels.slice(1).map((_label, index) => labels.slice(index).join('.'));

  const zones = await callCloudflare('Zone Read', async () =>
    Promise.all(names.map(async (name) => Array.fromAsync(client.zones.list({ name })))),
  );

  const found = zones.flat();
  const zone = found.find(({ status }) => status === 'active') ?? found[0];

  if (zone === undefined) {
    throw new Error(
      `The API token sees no zone for ${host}. Add the domain to your Cloudflare account, or give the token the right "Zone Read" for it.`,
    );
  }

  const { account, id, name, status } = zone;

  if (status !== 'active') {
    throw new Error(
      `The zone ${name} is not active yet. Set the nameservers of Cloudflare at the company where you bought the domain, and wait for the email of Cloudflare.`,
    );
  }

  return {
    accountId: account.id ?? '',
    accountName: account.name ?? '',
    zoneId: id,
    zoneName: name,
  };
}

async function readTeamDomain(client: CloudflareClient, accountId: string): Promise<string> {
  const { auth_domain: teamDomain } = await callCloudflare(
    'Access: Organizations, Identity Providers, and Groups Read',
    async () => client.zeroTrust.organizations.list({ account_id: accountId }),
  );

  if (teamDomain === undefined) {
    throw new Error('Cloudflare names no team domain for the Zero Trust organization.');
  }

  return teamDomain;
}

export async function findTeamServer(
  client: CloudflareClient,
  address: string,
): Promise<TeamServer> {
  const host = readHost(address);
  const zone = await findZone(client, host);
  const teamDomain = await readTeamDomain(client, zone.accountId);

  return {
    ...zone,
    address: `https://${host}`,
    host,
    name: toWorkerName(host),
    pagesHost: `pages.${host}`,
    teamDomain,
    title: `Soba ${host}`,
  };
}
