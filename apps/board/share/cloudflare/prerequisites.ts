import type { CloudflareClient } from './client.ts';
import type { TeamServer } from './team-server.ts';
import type { Account } from './token-accounts.ts';
import type { Zone } from './zone.ts';

import { callCloudflare, findObject } from './call-cloudflare.ts';
import { MissingRightError } from './missing-right-error.ts';
import { NotEnabledError } from './not-enabled-error.ts';
import { readHost, toServerName, toTeamServer } from './team-server.ts';
import { listTokenAccounts } from './token-accounts.ts';
import { hasSubdomain } from './workers-dev.ts';
import { findZone } from './zone.ts';

const DASHBOARD = 'https://dash.cloudflare.com';
const STATUS_WIDTH = 9;

// A part that the account needs before Soba can make a server in it.
interface Prerequisite {
  // What a person does about it, one line for each act.
  readonly acts: readonly string[];
  readonly name: string;
  // Only a missing part stops the command.
  readonly status: 'Done' | 'Later' | 'Missing';
}

interface CheckedPart<Value> {
  readonly prerequisite: Prerequisite;
  readonly value?: Value;
}

// Looks at one part alone, so no part hides another one.
async function checkPart<Value>(
  { acts, name }: Omit<Prerequisite, 'status'>,
  look: () => Promise<Value>,
): Promise<CheckedPart<Value>> {
  try {
    return { prerequisite: { acts: [], name, status: 'Done' }, value: await look() };
  } catch (error) {
    if (error instanceof NotEnabledError) {
      return { prerequisite: { acts, name, status: 'Missing' } };
    }

    if (error instanceof MissingRightError) {
      return { prerequisite: { acts: [error.message], name, status: 'Missing' } };
    }

    throw error;
  }
}

function describeInactiveZone({ accountId, name, nameservers, status }: Zone): Prerequisite {
  const page = `${DASHBOARD}/${accountId}/${name}`;

  if (status === 'initializing') {
    return {
      acts: [`Open ${page} and choose the Free plan. Cloudflare then shows the next step.`],
      name: `The domain ${name}. Nobody finished it at Cloudflare.`,
      status: 'Missing',
    };
  }

  return {
    acts: [
      `1. Check that Cloudflare has each record of your website and your email: ${page}/dns/records`,
      '2. Sign in at the company where you bought the domain. When DNSSEC is on there, turn it off.',
      `3. Replace the nameservers there with these: ${nameservers.join(' and ')}`,
      'Help with these steps: https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/',
      'It can take up to 24 hours. Cloudflare sends you an email when the domain is active. You can end this command and run it again then.',
    ],
    name: `The domain ${name}. Cloudflare waits for its nameservers.`,
    status: 'Missing',
  };
}

function describeMissingZone(
  host: string,
  accounts: readonly Account[],
  tokenLink: string,
): Prerequisite {
  const [account, ...others] = accounts;
  const place = account === undefined || others.length > 0 ? ':account' : account.id;
  const address = place === ':account' ? `${DASHBOARD}/?to=/${place}` : `${DASHBOARD}/${place}`;

  return {
    acts: [
      `Is it in another account? Then skip the rest. Make a token in that account: ${tokenLink}`,
      `Is it not at Cloudflare yet? Open ${address}/domains/overview, press "Onboard a domain" and choose the Free plan.`,
    ],
    name: `The domain of ${host}. This API token does not see it.`,
    status: 'Missing',
  };
}

async function checkZone(
  client: CloudflareClient,
  host: string,
  tokenLink: string,
): Promise<CheckedPart<Zone> & { readonly accounts: readonly Account[] }> {
  const { prerequisite, value: zone } = await checkPart(
    { acts: [], name: `The domain of ${host}` },
    async () => findZone(client, host),
  );

  if (zone !== undefined) {
    return {
      accounts: [{ id: zone.accountId, name: zone.accountName }],
      prerequisite:
        zone.status === 'active'
          ? { ...prerequisite, name: `The domain ${zone.name}` }
          : describeInactiveZone(zone),
      value: zone,
    };
  }

  const accounts = await listTokenAccounts(client);

  return {
    accounts,
    prerequisite:
      prerequisite.status === 'Missing'
        ? prerequisite
        : describeMissingZone(host, accounts, tokenLink),
  };
}

async function checkSignIn(
  client: CloudflareClient,
  { id, name }: Account,
): Promise<CheckedPart<string>> {
  const acts = [
    `Open https://one.dash.cloudflare.com and choose the account "${name}".`,
    'Choose a team name, which people see when they sign in, and the Free plan.',
    'Cloudflare asks for a payment method, also for the Free plan.',
  ];

  return checkPart({ acts, name: 'Zero Trust, the sign-in for your team' }, async () => {
    const { auth_domain: teamDomain } = await callCloudflare(
      'Access: Organizations, Identity Providers, and Groups Read',
      async () => client.zeroTrust.organizations.list({ account_id: id }),
    );

    if (teamDomain === undefined) {
      throw new Error('Cloudflare names no team domain for the Zero Trust organization.');
    }

    return teamDomain;
  });
}

// A bucket that is not there gives the same answer as one that is: R2 is on.
async function checkStorage(
  client: CloudflareClient,
  { id }: Account,
  bucket: string,
): Promise<CheckedPart<void>> {
  const acts = [
    `Open ${DASHBOARD}/${id}/r2/overview and turn R2 on.`,
    'Cloudflare asks for a payment method, also for the free amount.',
  ];

  return checkPart({ acts, name: 'R2, the storage for your pages' }, async () => {
    await findObject('Workers R2 Storage Read', async () =>
      client.r2.buckets.get(bucket, { account_id: id }),
    );
  });
}

async function checkSubdomain(
  client: CloudflareClient,
  { id }: Account,
): Promise<CheckedPart<boolean>> {
  const part = await checkPart({ acts: [], name: 'The workers.dev subdomain' }, async () =>
    hasSubdomain(client, id),
  );

  return part.value === false
    ? {
        prerequisite: {
          acts: ['You do nothing here. `soba setup` makes it after your yes.'],
          name: 'The workers.dev subdomain, which Cloudflare needs for each Worker',
          status: 'Later',
        },
      }
    : part;
}

function describeAccounts(accounts: readonly Account[]): string {
  const names = accounts.map(({ name }) => `"${name}"`).join(', ');

  if (accounts.length === 0) {
    return 'Cloudflare does not say which account this API token belongs to.';
  }

  return accounts.length === 1
    ? `The API token belongs to the Cloudflare account ${names}.`
    : `The API token belongs to the Cloudflare accounts ${names}.`;
}

function formatPrerequisites(
  accounts: readonly Account[],
  prerequisites: readonly Prerequisite[],
): string {
  const parts = prerequisites.map(({ acts, name, status }) =>
    [
      `  ${status.padEnd(STATUS_WIDTH)}${name}`,
      ...acts.map((act) => `  ${' '.repeat(STATUS_WIDTH)}${act}`),
    ].join('\n'),
  );

  return [
    `${describeAccounts(accounts)} Do each missing part in your browser:`,
    ...parts,
    'Nothing is changed yet.',
  ].join('\n\n');
}

/*
 * Finds the place for the server. When the account misses a part, the error lists all of them, with what a person does
 * about each one.
 */
export async function findTeamServer(
  client: CloudflareClient,
  address: string,
  tokenLink: string,
): Promise<TeamServer> {
  const host = readHost(address);
  const { accounts, prerequisite, value: zone } = await checkZone(client, host, tokenLink);
  const [account, ...others] = accounts;

  // Which of several accounts gets the server is not known without its domain.
  if (account === undefined || others.length > 0) {
    const rest = {
      acts: ['Soba looks at them when it sees the domain.'],
      name: 'Zero Trust, R2 and the workers.dev subdomain',
      status: 'Later',
    } as const;

    throw new Error(formatPrerequisites(accounts, [prerequisite, rest]));
  }

  const [signIn, storage, subdomain] = await Promise.all([
    checkSignIn(client, account),
    checkStorage(client, account, toServerName(host)),
    checkSubdomain(client, account),
  ]);

  const prerequisites = [
    prerequisite,
    signIn.prerequisite,
    storage.prerequisite,
    subdomain.prerequisite,
  ];

  if (
    zone === undefined ||
    signIn.value === undefined ||
    prerequisites.some(({ status }) => status === 'Missing')
  ) {
    throw new Error(formatPrerequisites(accounts, prerequisites));
  }

  return toTeamServer(host, zone, signIn.value);
}
