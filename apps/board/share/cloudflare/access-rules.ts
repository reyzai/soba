import { isIPv6 } from 'node:net';
import { z } from 'zod';

import type { ServerContext } from './team-server.ts';

import { isPublicDomain } from './allowed-people.ts';
import { callCloudflare } from './call-cloudflare.ts';

// Wider than the networks of one company.
const WIDEST_IPV4_PREFIX = 16;
const WIDEST_IPV6_PREFIX = 32;

/*
 * A stranger meets none of them: each one names a person, or something that only the team gives to a person or a
 * machine. A kind that is not here counts as open, such as a country, a login method or one that is new.
 */
const CLOSED_KINDS = [
  'auth_context',
  'azureAD',
  'certificate',
  'cloudflare_account_member',
  'common_name',
  'email',
  'email_list',
  'external_evaluation',
  'github-organization',
  'gsuite',
  'ip_list',
  'linked_app_token',
  'oidc',
  'okta',
  'saml',
  'service_token',
  'service_token_tag',
];

export const TEAM_ONLY: ReadonlySet<string> = new Set(CLOSED_KINDS);

// A login method that is new in the account changes nothing for the last two.
export const UNCHANGED_BY_LOGIN: ReadonlySet<string> = new Set([
  ...CLOSED_KINDS,
  'any_valid_service_token',
  'login_method',
]);

// A rule of another kind keeps its name alone.
const RULE = z.looseObject({
  email: z.object({ email: z.string() }).optional(),
  email_domain: z.object({ domain: z.string() }).optional(),
  group: z.object({ id: z.string() }).optional(),
  ip: z.object({ ip: z.string() }).optional(),
  service_token: z.object({ token_id: z.string() }).optional(),
});

type Rule = z.infer<typeof RULE>;

// A person meets one of the first rules, and each of the second.
export const RULES = z.object({
  include: z.array(RULE).default([]),
  require: z.array(RULE).default([]),
});

type Rules = z.infer<typeof RULES>;

const GROUP = RULES.extend({ id: z.string() });

// The rule groups of the account by their ID.
export type AccessGroups = ReadonlyMap<string, Rules>;

export async function readAccessGroups({ client, server }: ServerContext): Promise<AccessGroups> {
  const groups = await callCloudflare(
    'Access: Organizations, Identity Providers, and Groups Read',
    async () =>
      Array.fromAsync(client.zeroTrust.access.groups.list({ account_id: server.accountId })),
  );

  return new Map(
    z
      .array(GROUP)
      .parse(groups)
      .map((group) => [group.id, group]),
  );
}

function isWideNetwork(network: string): boolean {
  const [address = '', prefix] = network.split('/', 2);
  const widest = isIPv6(address) ? WIDEST_IPV6_PREFIX : WIDEST_IPV4_PREFIX;

  return prefix !== undefined && Number(prefix) < widest;
}

// Finds a rule that lets a stranger in. A country that each person must be in too keeps nobody out, and a second
// rule that only the team meets does.
export class OpenRuleFinder {
  readonly #closedKinds: ReadonlySet<string>;
  readonly #groups: AccessGroups;

  public constructor(groups: AccessGroups, closedKinds: ReadonlySet<string>) {
    this.#closedKinds = closedKinds;
    this.#groups = groups;
  }

  public findRule({ include, require }: Rules): Rule | undefined {
    return require.every((rule) => this.#isOpen(rule))
      ? include.find((rule) => this.#isOpen(rule))
      : undefined;
  }

  #isOpen(rule: Rule): boolean {
    if (rule.email_domain) {
      return isPublicDomain(rule.email_domain.domain);
    }

    if (rule.ip) {
      return isWideNetwork(rule.ip.ip);
    }

    if (rule.group) {
      return this.#isOpenGroup(rule.group.id);
    }

    return !Object.keys(rule).some((kind) => this.#closedKinds.has(kind));
  }

  #isOpenGroup(id: string): boolean {
    const group = this.#groups.get(id);
    // Without the group itself, two groups that name each other have an end.
    const otherGroups = new Map([...this.#groups].filter(([otherId]) => otherId !== id));

    return (
      group === undefined ||
      new OpenRuleFinder(otherGroups, this.#closedKinds).findRule(group) !== undefined
    );
  }
}
