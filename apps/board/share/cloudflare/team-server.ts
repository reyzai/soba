import type { CloudflareClient } from './client.ts';
import type { Zone } from './zone.ts';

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

export function toServerName(host: string): string {
  return `soba-${host.replaceAll('.', '-')}`.slice(0, LONGEST_NAME).replace(/-+$/u, '');
}

export function toTeamServer(host: string, zone: Zone, teamDomain: string): TeamServer {
  return {
    accountId: zone.accountId,
    accountName: zone.accountName,
    address: `https://${host}`,
    host,
    name: toServerName(host),
    pagesHost: `pages.${host}`,
    teamDomain,
    title: `Soba ${host}`,
    zoneId: zone.id,
    zoneName: zone.name,
  };
}
