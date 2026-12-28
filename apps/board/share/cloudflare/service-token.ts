import { z } from 'zod';

import type { GitHubRepository } from './github-secrets.ts';
import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { attachPolicy, findApplication } from './access-application.ts';
import { admitsServiceToken, putServicePolicy } from './access-policies.ts';
import { callCloudflare } from './call-cloudflare.ts';
import { findGitHubRepository, saveGitHubSecret } from './github-secrets.ts';

const RIGHT = 'Access: Service Tokens Write';

// `soba publish` reads its variables by these names too.
const CLIENT_ID = 'CF_ACCESS_CLIENT_ID';
const CLIENT_SECRET = 'CF_ACCESS_CLIENT_SECRET';

interface Credentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

// GitHub leaves out the parts of a second, and its clock is not that of Cloudflare.
const CLOCK_DIFFERENCE_MS = 60_000;

export interface DeliveryOptions {
  // Somebody reads the output, or asked for the secret in it.
  readonly mayPrint: boolean;
  // A person reads the plan and answers it, so it can replace a secret that is not from this command.
  readonly mayReplace: boolean;
  readonly usesGitHub: boolean;
}

const SERVICE_TOKEN = z.object({
  created_at: z.coerce.date().optional(),
  id: z.string(),
  name: z.string().optional(),
});

type ServiceToken = z.infer<typeof SERVICE_TOKEN>;

async function listServiceTokens({ client, server }: ServerContext): Promise<ServiceToken[]> {
  const tokens = await callCloudflare(RIGHT, async () =>
    Array.fromAsync(client.zeroTrust.access.serviceTokens.list({ account_id: server.accountId })),
  );

  return z.array(SERVICE_TOKEN).parse(tokens);
}

async function findServiceToken(context: ServerContext): Promise<ServiceToken | undefined> {
  const tokens = await listServiceTokens(context);

  return tokens.find(({ name }) => name === context.server.title);
}

// Cloudflare shows a secret once. When an earlier run stopped with it, the token gets a new one.
async function createCredentials(context: ServerContext): Promise<Credentials> {
  const { client, server } = context;
  const { id } = (await findServiceToken(context)) ?? {};
  const params = { account_id: server.accountId };

  const answer = await callCloudflare(RIGHT, async () =>
    id === undefined
      ? client.zeroTrust.access.serviceTokens.create({ ...params, name: server.title })
      : client.zeroTrust.access.serviceTokens.rotate(id, params),
  );

  const { client_id: clientId, client_secret: clientSecret } = answer;

  if (clientId === undefined || clientSecret === undefined) {
    throw new Error('Cloudflare gave no secret for the service token.');
  }

  return { clientId, clientSecret };
}

function printCredentials({ clientId, clientSecret }: Credentials): void {
  process.stderr.write(
    `\nThe service token for CI. The secret shows only this once, so put both into the secrets of your CI now:\n\n  ${CLIENT_ID}=${clientId}\n  ${CLIENT_SECRET}=${clientSecret}\n\n`,
  );
}

async function deliverCredentials(
  credentials: Credentials,
  repository: GitHubRepository | undefined,
): Promise<void> {
  if (repository === undefined) {
    printCredentials(credentials);

    return;
  }

  await saveGitHubSecret(repository.name, CLIENT_ID, credentials.clientId);
  await saveGitHubSecret(repository.name, CLIENT_SECRET, credentials.clientSecret);
}

async function admitToken(context: ServerContext): Promise<void> {
  const tokens = await listServiceTokens(context);
  const tokenId = tokens.find(({ name }) => name === context.server.title)?.id;

  if (tokenId === undefined) {
    throw new Error(`The Access service token "${context.server.title}" is gone.`);
  }

  const accountTokens = new Set(tokens.map(({ id }) => id));
  const policyId = await putServicePolicy(context, tokenId, accountTokens);

  await attachPolicy(context, policyId);
}

function listTakenNames({ secrets }: GitHubRepository): string[] {
  return [CLIENT_ID, CLIENT_SECRET].filter((name) => secrets.has(name));
}

// A secret from before the service token holds the value of another one.
function refuseForeignSecrets(repository: GitHubRepository, token: ServiceToken | undefined): void {
  const { name, secrets } = repository;

  const oldest =
    token?.created_at === undefined
      ? Number.POSITIVE_INFINITY
      : token.created_at.getTime() - CLOCK_DIFFERENCE_MS;

  const secret = listTakenNames(repository).find((taken) => Number(secrets.get(taken)) < oldest);

  if (secret !== undefined) {
    throw new Error(
      `${name} on GitHub has a secret ${secret} already, which is not from this command, so Soba does not replace it without a question. Run the command in a terminal without --yes, or delete the secret, or add --print-secret and put the new one where you want it.`,
    );
  }
}

function describeDelivery(repository: GitHubRepository | undefined): string {
  if (repository === undefined) {
    return 'Its secret shows here once.';
  }

  const taken = listTakenNames(repository);

  const replacement =
    taken.length === 0
      ? ''
      : ` This replaces ${taken.join(' and ')} there, and nobody can read the old value again.`;

  return `Its two values go into the secrets of ${repository.name} on GitHub: ${CLIENT_ID} and ${CLIENT_SECRET}.${replacement}`;
}

/*
 * The policy comes after the secret is where it belongs. So an application without the policy says that the secret
 * got lost on the way.
 */
export async function listServiceTokenSteps(
  context: ServerContext,
  { mayPrint, mayReplace, usesGitHub }: DeliveryOptions,
): Promise<readonly Step[]> {
  const { title } = context.server;

  const [application, token, repository] = await Promise.all([
    findApplication(context),
    findServiceToken(context),
    usesGitHub ? findGitHubRepository() : undefined,
  ]);

  const tokenId = token?.id;

  if (
    tokenId !== undefined &&
    application?.policies.some((policy) => admitsServiceToken(policy, tokenId)) === true
  ) {
    return [];
  }

  if (repository !== undefined && !mayReplace) {
    refuseForeignSecrets(repository, token);
  }

  if (repository === undefined && !mayPrint) {
    process.stderr.write(
      'CI gets no service token now, because nobody sees its secret here. Sign in to GitHub with gh, or add --print-secret.\n\n',
    );

    return [];
  }

  return [
    {
      change: `The Access service token "${title}", with which CI publishes. ${describeDelivery(repository)} It ends after one year.`,
      run: async () => {
        await deliverCredentials(await createCredentials(context), repository);
      },
    },
    {
      change: `The Access policy "${title} CI", which lets in this service token.`,
      run: async () => admitToken(context),
    },
  ];
}
