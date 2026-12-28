import { SOBA_COMMAND } from '@soba/config';
import { z } from 'zod';

import { dropFields } from '#share/drop-fields.ts';

import type { Policy } from './access-policies.ts';
import type { Step } from './step.ts';
import type { ServerContext, TeamServer } from './team-server.ts';

import { refuseOpenApplication } from './access-guard.ts';
import { findPeoplePolicy, listPolicies, POLICY } from './access-policies.ts';
import { readAccessGroups } from './access-rules.ts';
import { callCloudflare } from './call-cloudflare.ts';
import { findWorker } from './deployed-worker.ts';

const RIGHT = 'Access: Apps and Policies Write';

const DESTINATION = z.looseObject({
  // The paths that ask for no sign-in.
  overrides: z.array(z.json()).optional(),
  type: z.string().default('public'),
  uri: z.string().optional(),
});

// It keeps the fields that a person set by hand, because an update replaces the whole application.
const APPLICATION = z.looseObject({
  // The login methods that it takes. Without one, it takes each one of the account.
  allowed_idps: z.array(z.string()).optional(),
  // Some kinds, such as the login page of the team, have none.
  aud: z.string().default(''),
  destinations: z.array(DESTINATION).default([]),
  domain: z.string().optional(),
  http_only_cookie_attribute: z.boolean().default(false),
  id: z.string(),
  name: z.string().default(''),
  policies: z.array(POLICY).default([]),
  same_site_cookie_attribute: z.string().optional(),
  self_hosted_domains: z.array(z.string()).default([]),
});

// The code of a story runs in the browser of its viewer, and no code may read the token there. `lax` still lets a
// link in a chat open the board.
const COOKIES = {
  http_only_cookie_attribute: true,
  same_site_cookie_attribute: 'lax',
} as const;

// With `none`, another website could send requests in the name of a person. A team can choose the strict one.
const SAFE_SAME_SITE = new Set(['lax', 'strict']);

export type Application = z.infer<typeof APPLICATION>;

// Cloudflare gives them, and an update leaves them out. The destinations say the same as the domains.
const READ_ONLY_FIELDS = new Set(['aud', 'created_at', 'id', 'self_hosted_domains', 'updated_at']);

function listAddresses({ destinations, domain, self_hosted_domains }: Application): Set<string> {
  const names = [domain, ...self_hosted_domains, ...destinations.map(({ uri }) => uri)];

  return new Set(names.flatMap((name) => name ?? []));
}

function isForServer(application: Application, { host, pagesHost }: TeamServer): boolean {
  const addresses = listAddresses(application);

  return addresses.has(host) && addresses.has(pagesHost);
}

// An application for a path of a host wins over the one for the whole host.
function hasServerHost(application: Application, { host, pagesHost }: TeamServer): boolean {
  return [...listAddresses(application)].some((address) => {
    const [name] = address.split('/', 1);

    return name === host || name === pagesHost;
  });
}

export async function listApplications({ client, server }: ServerContext): Promise<Application[]> {
  const applications = await callCloudflare('Access: Apps and Policies Read', async () =>
    Array.fromAsync(client.zeroTrust.access.applications.list({ account_id: server.accountId })),
  );

  return z.array(APPLICATION).parse(applications);
}

function findCovering(
  applications: readonly Application[],
  server: TeamServer,
): Application | undefined {
  return applications.find((application) => isForServer(application, server));
}

// The application in front of both hosts, by any name.
export async function findApplication(context: ServerContext): Promise<Application | undefined> {
  return findCovering(await listApplications(context), context.server);
}

// An update sends each policy as a link. A policy that only this application has could lose its rules then.
function refuseUnsharedPolicy(
  { name, policies }: Application,
  accountPolicies: readonly Policy[],
): void {
  const ids = new Set(accountPolicies.map(({ id }) => id));
  const unshared = policies.find(({ id }) => !ids.has(id));

  if (unshared !== undefined) {
    throw new Error(
      `The policy "${unshared.name ?? unshared.id}" belongs to the Access application "${name}" alone, so Soba cannot keep it. Convert it to a reusable policy in the Zero Trust dashboard, and run the command again.`,
    );
  }
}

// An application for a path of a host decides about that path alone, so each one counts.
export async function refuseOpenApplications(context: ServerContext): Promise<void> {
  const [applications, groups] = await Promise.all([
    listApplications(context),
    readAccessGroups(context),
  ]);

  for (const application of applications.filter((other) => hasServerHost(other, context.server))) {
    refuseOpenApplication(application, groups);
  }
}

// The last look before a host exists. Without the application, everybody could ask the Worker.
export async function checkGuard(context: ServerContext): Promise<void> {
  const { host, pagesHost } = context.server;

  if ((await findApplication(context)) === undefined) {
    throw new Error(
      `No Access application guards ${host} and ${pagesHost}, so they stay closed. Run ${SOBA_COMMAND} setup.`,
    );
  }

  await refuseOpenApplications(context);
}

async function describeForeignApplication(
  context: ServerContext,
  application: Application,
): Promise<string> {
  const { host, pagesHost, title } = context.server;
  const addresses = [...listAddresses(application)].join(', ');
  const worker = await findWorker(context);

  if (worker?.audience === application.aud) {
    return `The Access application "${application.name}" guards this server, for ${addresses}, but not as Soba made it. Do not delete it, because that takes the sign-in away from ${host}. Give it the name "${title}" and the hostnames ${host} and ${pagesHost} again in the Zero Trust dashboard, and run the command again.`;
  }

  return `The Access application "${application.name}" is there already, for ${addresses}. It is not from Soba, so Soba does not touch it. Choose another host than ${host} and ${pagesHost}. When nobody needs the application, you can delete it in the Zero Trust dashboard.`;
}

// The application of the server. It refuses each other one that could decide about one of the hosts.
async function findOwnApplication(context: ServerContext): Promise<Application | undefined> {
  const { server } = context;
  const applications = await listApplications(context);

  const own = applications.find(
    (application) => application.name === server.title && isForServer(application, server),
  );

  const foreign = applications.find(
    (application) =>
      application !== own &&
      (application.name === server.title || hasServerHost(application, server)),
  );

  if (foreign !== undefined) {
    throw new Error(await describeForeignApplication(context, foreign));
  }

  if (own !== undefined) {
    refuseOpenApplication(own, await readAccessGroups(context));
    refuseUnsharedPolicy(own, await listPolicies(context));
  }

  return own;
}

function hasSafeSameSite({ same_site_cookie_attribute: sameSite = '' }: Application): boolean {
  return SAFE_SAME_SITE.has(sameSite);
}

function hasSafeCookies(application: Application): boolean {
  return application.http_only_cookie_attribute && hasSafeSameSite(application);
}

// Replaces the application by itself with the change. A policy goes back as a link to it.
async function updateApplication(
  { client, server }: ServerContext,
  application: Application,
  addedPolicies: readonly string[],
): Promise<void> {
  const policies = [...application.policies.map(({ id }) => id), ...addedPolicies];

  const body = {
    ...dropFields(application, READ_ONLY_FIELDS),
    ...COOKIES,
    ...(hasSafeSameSite(application) && {
      same_site_cookie_attribute: application.same_site_cookie_attribute,
    }),
    policies: policies.map((id, index) => ({ id, precedence: index + 1 })),
  };

  await callCloudflare(RIGHT, async () =>
    client.put(`/accounts/${server.accountId}/access/apps/${application.id}`, { body }),
  );
}

export async function attachPolicy(context: ServerContext, policyId: string): Promise<void> {
  const application = await findOwnApplication(context);

  if (application === undefined) {
    throw new Error(`The Access application "${context.server.title}" is gone.`);
  }

  if (!application.policies.some(({ id }) => id === policyId)) {
    await updateApplication(context, application, [policyId]);
  }
}

async function findMissingPolicies(
  context: ServerContext,
  application: Application,
): Promise<string[]> {
  const { policy } = (await findPeoplePolicy(context)) ?? {};
  const attached = new Set(application.policies.map(({ id }) => id));

  return policy === undefined || attached.has(policy.id) ? [] : [policy.id];
}

async function putApplication(context: ServerContext): Promise<void> {
  const { client, server } = context;
  const application = await findOwnApplication(context);

  if (application !== undefined) {
    await updateApplication(context, application, await findMissingPolicies(context, application));

    return;
  }

  const { policy } = (await findPeoplePolicy(context)) ?? {};

  if (policy === undefined) {
    throw new Error(`The Access policy "${server.title}" is gone.`);
  }

  await callCloudflare(RIGHT, async () =>
    client.zeroTrust.access.applications.create({
      ...COOKIES,
      account_id: server.accountId,
      destinations: [server.host, server.pagesHost].map((uri) => ({ type: 'public', uri })),
      domain: server.host,
      name: server.title,
      policies: [{ id: policy.id, precedence: 1 }],
      type: 'self_hosted',
    }),
  );
}

export async function findApplicationStep(context: ServerContext): Promise<Step | undefined> {
  const { host, pagesHost, title } = context.server;
  const application = await findOwnApplication(context);

  if (application === undefined) {
    return {
      change: `The Access application "${title}", which guards ${host} and ${pagesHost}.`,
      run: async () => putApplication(context),
    };
  }

  const missingPolicies = await findMissingPolicies(context, application);

  if (hasSafeCookies(application) && missingPolicies.length === 0) {
    return undefined;
  }

  return {
    change: `The Access application "${title}": its policy, and cookies that no code in a page can read.`,
    run: async () => putApplication(context),
  };
}
