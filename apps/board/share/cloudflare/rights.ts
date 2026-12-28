// The rights of an API token by their names at Cloudflare, with the ID that a link to a new token takes.
const RIGHTS = {
  'Access: Apps and Policies Read': '7ea222f6d5064cfa89ea366d7c1fee89',
  'Access: Apps and Policies Write': '1e13c5124ca64b72b1969a67e8829049',
  'Access: Organizations, Identity Providers, and Groups Read': '26bc23f853634eb4bff59983b9064fde',
  'Access: Organizations, Identity Providers, and Groups Write': 'bfe0d8686a584fa680f4c53b5eb0de6d',
  'Access: Service Tokens Write': 'a1c0fec57cf94af79479a6d827fa518c',
  'DNS Read': '82e64a83756745bbbb1c9c2701bf816b',
  'Workers R2 Storage Read': 'b4992e1108244f5d8bfbd5744320c2e1',
  'Workers R2 Storage Write': 'bf7481a1826f439697cb59a20b22293e',
  'Workers Routes Read': '2072033d694d415a936eaeb94e6405b8',
  'Workers Scripts Write': 'e086da7e2179491d91ee5f35b3ca210a',
  'Zone Read': 'c8fed203ed3043cba015a93ad1616f1f',
} as const;

export type Right = keyof typeof RIGHTS;

export const SETUP_RIGHTS: readonly Right[] = [
  'Zone Read',
  'DNS Read',
  'Workers Routes Read',
  'Access: Organizations, Identity Providers, and Groups Write',
  'Access: Apps and Policies Write',
  'Access: Service Tokens Write',
  'Workers R2 Storage Write',
  'Workers Scripts Write',
];

export const DEPLOY_RIGHTS: readonly Right[] = [
  'Zone Read',
  'Access: Organizations, Identity Providers, and Groups Read',
  'Access: Apps and Policies Read',
  'Workers R2 Storage Read',
  'Workers Routes Read',
  'Workers Scripts Write',
];

// Opens the page for a new token of an account, with the rights selected.
export function toTokenLink(name: string, rights: readonly Right[]): string {
  // The dashboard reads the kind of the right from its ID, and still asks for a `type`.
  const keys = rights.map((right) => ({
    key: RIGHTS[right],
    type: right.endsWith('Write') ? 'edit' : 'read',
  }));

  const query = new URLSearchParams({ name, permissionGroupKeys: JSON.stringify(keys) });

  // The dashboard asks for the account in place of `:account`, and wants this part as it is.
  return `https://dash.cloudflare.com/?to=/:account/api-tokens&${query.toString()}`;
}
