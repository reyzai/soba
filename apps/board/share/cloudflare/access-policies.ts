import type { AccessRule } from 'cloudflare/resources/zero-trust/access/applications/policies';
import type { PolicyCreateParams } from 'cloudflare/resources/zero-trust/access/policies';

import { z } from 'zod';

import { dropFields } from '#share/drop-fields.ts';

import type { AllowedPeople } from './allowed-people.ts';
import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { formatAllowedPeople } from './allowed-people.ts';
import { callCloudflare } from './call-cloudflare.ts';

const RIGHT = 'Access: Apps and Policies Write';

// A rule of another kind, such as a group, keeps its name alone.
const RULE = z.looseObject({
  email: z.object({ email: z.string() }).optional(),
  email_domain: z.object({ domain: z.string() }).optional(),
  service_token: z.object({ token_id: z.string() }).optional(),
});

// It keeps the rules that a person set by hand, because an update replaces the whole policy.
export const POLICY = z.looseObject({
  decision: z.string().optional(),
  id: z.string(),
  include: z.array(RULE).default([]),
  name: z.string().optional(),
  precedence: z.number().optional(),
});

export type Policy = z.infer<typeof POLICY>;

// Cloudflare gives them, and an update leaves them out. The place belongs to one application.
const READ_ONLY_FIELDS = new Set([
  'account_id',
  'app_count',
  'created_at',
  'id',
  'precedence',
  'reusable',
  'updated_at',
]);

type Rules = Pick<Policy, 'decision' | 'include'>;

// The policies of the account, which each application can have.
export async function listPolicies({ client, server }: ServerContext): Promise<Policy[]> {
  const policies = await callCloudflare('Access: Apps and Policies Read', async () =>
    Array.fromAsync(client.zeroTrust.access.policies.list({ account_id: server.accountId })),
  );

  return z.array(POLICY).parse(policies);
}

async function findPolicy(context: ServerContext, name: string): Promise<Policy | undefined> {
  const policies = await listPolicies(context);

  return policies.find((policy) => policy.name === name);
}

// Makes the policy, or changes these rules alone.
async function putPolicy(
  { client, server }: ServerContext,
  policy: Policy | undefined,
  rules: Pick<PolicyCreateParams, 'decision' | 'include' | 'name'>,
): Promise<string> {
  const params = { account_id: server.accountId, ...rules };

  const { id } = POLICY.parse(
    await callCloudflare(RIGHT, async () =>
      policy === undefined
        ? client.zeroTrust.access.policies.create(params)
        : client.zeroTrust.access.policies.update(policy.id, {
            ...dropFields(policy, READ_ONLY_FIELDS),
            ...params,
          }),
    ),
  );

  return id;
}

function toPeopleRules({ addresses, domains }: AllowedPeople): AccessRule[] {
  return [
    ...domains.map((domain) => ({ email_domain: { domain } })),
    ...addresses.map((email) => ({ email: { email } })),
  ];
}

// Answers nothing for a policy that somebody else made for something else.
function readPeople({ decision, include }: Rules): AllowedPeople | undefined {
  const addresses = include.flatMap(({ email }) => email?.email ?? []);
  const domains = include.flatMap((rule) => rule.email_domain?.domain ?? []);

  return decision === 'allow' && addresses.length + domains.length === include.length
    ? { addresses, domains }
    : undefined;
}

function isSame(left: AllowedPeople, right: AllowedPeople): boolean {
  const [leftNames, rightNames] = [left, right].map(
    ({ addresses, domains }) => new Set([...addresses, ...domains]),
  );

  return leftNames?.symmetricDifference(rightNames ?? new Set()).size === 0;
}

// The people that the policy of the server lets in. Nothing when the account has no such policy yet.
export async function findPeoplePolicy(
  context: ServerContext,
): Promise<{ readonly people: AllowedPeople; readonly policy: Policy } | undefined> {
  const { title } = context.server;
  const policy = await findPolicy(context, title);

  if (policy === undefined) {
    return undefined;
  }

  const people = readPeople(policy);

  if (people === undefined) {
    throw new Error(
      `The Access policy "${title}" has other rules than those of Soba, so Soba does not touch it. Rename or delete it in the Zero Trust dashboard, and run the command again.`,
    );
  }

  return { people, policy };
}

export async function findPeoplePolicyStep(
  context: ServerContext,
  people: AllowedPeople,
): Promise<Step | undefined> {
  const { server } = context;
  const current = await findPeoplePolicy(context);

  if (current !== undefined && isSame(current.people, people)) {
    return undefined;
  }

  const names = formatAllowedPeople(people);

  return {
    change:
      current === undefined
        ? `The Access policy "${server.title}", which lets in ${names}.`
        : `Another list in the Access policy "${server.title}": ${names}. Until now: ${formatAllowedPeople(current.people)}.`,
    run: async () => {
      const latest = await findPeoplePolicy(context);

      await putPolicy(context, latest?.policy, {
        decision: 'allow',
        include: toPeopleRules(people),
        name: server.title,
      });
    },
  };
}

function isServicePolicy({ decision, include }: Rules): boolean {
  return (
    decision === 'non_identity' && include.every((rule) => Object.hasOwn(rule, 'service_token'))
  );
}

/*
 * The policy that lets in the service token, and no person. A new token takes the place of a deleted one. Each other
 * token that a team added stays, as long as the account has it.
 */
export async function putServicePolicy(
  context: ServerContext,
  tokenId: string,
  accountTokens: ReadonlySet<string>,
): Promise<string> {
  const name = `${context.server.title} CI`;
  const policy = await findPolicy(context, name);

  if (policy !== undefined && !isServicePolicy(policy)) {
    throw new Error(
      `The Access policy "${name}" lets in something else than a service token, so Soba does not touch it. Rename or delete it in the Zero Trust dashboard, and run the command again.`,
    );
  }

  const oldTokens = policy?.include.flatMap((rule) => rule.service_token?.token_id ?? []) ?? [];
  const tokens = new Set([...oldTokens.filter((id) => accountTokens.has(id)), tokenId]);

  return putPolicy(context, policy, {
    decision: 'non_identity',
    include: [...tokens].map((id) => ({ service_token: { token_id: id } })),
    name,
  });
}

export function admitsServiceToken({ decision, include }: Rules, tokenId: string): boolean {
  return (
    decision === 'non_identity' && include.some((rule) => rule.service_token?.token_id === tokenId)
  );
}

// Include means "or". A rule for everyone lets a stranger in, and so does one for a login method that takes each
// email address.
export function admitsEverybody({ decision, include }: Rules): boolean {
  return (
    decision === 'bypass' ||
    include.some((rule) => Object.hasOwn(rule, 'everyone') || Object.hasOwn(rule, 'login_method'))
  );
}
