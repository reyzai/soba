import type { z } from 'zod';

import { BaseAccounts } from 'cloudflare/resources/accounts/accounts';
import { BaseRecords } from 'cloudflare/resources/dns/records';
import { BaseBuckets } from 'cloudflare/resources/r2/buckets/buckets';
import { BaseCustom } from 'cloudflare/resources/r2/buckets/domains/custom';
import { BaseManaged } from 'cloudflare/resources/r2/buckets/domains/managed';
import { BaseObjects } from 'cloudflare/resources/r2/buckets/objects';
import { BaseDomains } from 'cloudflare/resources/workers/domains';
import { BaseRoutes } from 'cloudflare/resources/workers/routes';
import { BaseScriptAndVersionSettings } from 'cloudflare/resources/workers/scripts/script-and-version-settings';
import { BaseSubdomain } from 'cloudflare/resources/workers/scripts/subdomain';
import { BaseSubdomains } from 'cloudflare/resources/workers/subdomains';
import { BaseApplications } from 'cloudflare/resources/zero-trust/access/applications/applications';
import { BaseGroups } from 'cloudflare/resources/zero-trust/access/groups';
import { BasePolicies } from 'cloudflare/resources/zero-trust/access/policies';
import { BaseServiceTokens } from 'cloudflare/resources/zero-trust/access/service-tokens';
import { BaseIdentityProviders } from 'cloudflare/resources/zero-trust/identity-providers';
import { BaseOrganizations } from 'cloudflare/resources/zero-trust/organizations';
import { BaseZones } from 'cloudflare/resources/zones/zones';
import { createClient } from 'cloudflare/tree-shakable';

// The parts that Soba uses, because the whole client is large.
const RESOURCES = [
  BaseAccounts,
  BaseApplications,
  BaseBuckets,
  BaseCustom,
  BaseDomains,
  BaseGroups,
  BaseIdentityProviders,
  BaseManaged,
  BaseObjects,
  BaseOrganizations,
  BasePolicies,
  BaseRecords,
  BaseRoutes,
  BaseScriptAndVersionSettings,
  BaseServiceTokens,
  BaseSubdomain,
  BaseSubdomains,
  BaseZones,
] as const;

export type CloudflareClient = ReturnType<typeof createClient<typeof RESOURCES>>;

const NO_CONTENT = 204;

// `fetch` quotes a header that it refuses, and this one is a secret.
const TOKEN = /^[!-~]+$/u;

/*
 * Cloudflare answers `null` for a field without a value, also where its schema names no `null`. Without these fields,
 * an answer has the types that the client promises, and an update sends none of them back.
 */
async function fetchWithoutNulls(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  // The API sends no redirect, and a request can hold the token and the settings of the server.
  const response = await fetch(input, { ...init, redirect: 'manual' });
  const isJson = response.headers.get('content-type')?.startsWith('application/json') ?? false;

  if (response.status === NO_CONTENT || !isJson) {
    return response;
  }

  return Response.json(
    JSON.parse(await response.text(), (_name, value: z.core.util.JSONType) => value ?? undefined),
    response,
  );
}

/*
 * The client would read each value that is not here from the environment: another address gets the token, another
 * account signs in, and a log shows both.
 */
export function createCloudflareClient(apiToken: string): CloudflareClient {
  if (!TOKEN.test(apiToken)) {
    throw new Error(
      'This is no API token of Cloudflare. A token is one word, without a space or a line break.',
    );
  }

  return createClient({
    apiEmail: null,
    apiKey: null,
    apiToken,
    baseURL: 'https://api.cloudflare.com/client/v4',
    fetch: fetchWithoutNulls,
    logLevel: 'off',
    // It would send a request again whose answer got lost, and so make an object twice.
    maxRetries: 0,
    resources: RESOURCES,
    userServiceKey: null,
  });
}
