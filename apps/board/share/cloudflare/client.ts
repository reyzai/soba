import { BaseRecords } from 'cloudflare/resources/dns/records';
import { BaseBuckets } from 'cloudflare/resources/r2/buckets/buckets';
import { BaseCustom } from 'cloudflare/resources/r2/buckets/domains/custom';
import { BaseManaged } from 'cloudflare/resources/r2/buckets/domains/managed';
import { BaseObjects } from 'cloudflare/resources/r2/buckets/objects';
import { BaseDomains } from 'cloudflare/resources/workers/domains';
import { BaseScriptAndVersionSettings } from 'cloudflare/resources/workers/scripts/script-and-version-settings';
import { BaseApplications } from 'cloudflare/resources/zero-trust/access/applications/applications';
import { BasePolicies } from 'cloudflare/resources/zero-trust/access/policies';
import { BaseServiceTokens } from 'cloudflare/resources/zero-trust/access/service-tokens';
import { BaseIdentityProviders } from 'cloudflare/resources/zero-trust/identity-providers';
import { BaseOrganizations } from 'cloudflare/resources/zero-trust/organizations';
import { BaseZones } from 'cloudflare/resources/zones/zones';
import { createClient } from 'cloudflare/tree-shakable';

// The parts that Soba uses, because the whole client is large.
const RESOURCES = [
  BaseApplications,
  BaseBuckets,
  BaseCustom,
  BaseDomains,
  BaseIdentityProviders,
  BaseManaged,
  BaseObjects,
  BaseOrganizations,
  BasePolicies,
  BaseRecords,
  BaseScriptAndVersionSettings,
  BaseServiceTokens,
  BaseZones,
] as const;

export type CloudflareClient = ReturnType<typeof createClient<typeof RESOURCES>>;

/*
 * The client would read each value that is not here from the environment: another address gets the token, another
 * account signs in, and a log shows both.
 */
export function createCloudflareClient(apiToken: string): CloudflareClient {
  return createClient({
    apiEmail: null,
    apiKey: null,
    apiToken,
    baseURL: 'https://api.cloudflare.com/client/v4',
    logLevel: 'off',
    // It would send a request again whose answer got lost, and so make an object twice.
    maxRetries: 0,
    resources: RESOURCES,
    userServiceKey: null,
  });
}
