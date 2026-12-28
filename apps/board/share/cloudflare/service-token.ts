import type { ServiceToken } from 'cloudflare/resources/zero-trust/access/service-tokens';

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

export interface DeliveryOptions {
  // Somebody reads the output, or asked for the secret in it.
  readonly mayPrint: boolean;
  readonly usesGitHub: boolean;
}

async function listServiceTokens({ client, server }: ServerContext): Promise<ServiceToken[]> {
  return callCloudflare(RIGHT, async () =>
    Array.fromAsync(client.zeroTrust.access.serviceTokens.list({ account_id: server.accountId })),
  );
}

async function findServiceToken(context: ServerContext): Promise<string | undefined> {
  const tokens = await listServiceTokens(context);

  return tokens.find(({ name }) => name === context.server.title)?.id;
}

// Cloudflare shows a secret once. When an earlier run stopped with it, the token gets a new one.
async function createCredentials(context: ServerContext): Promise<Credentials> {
  const { client, server } = context;
  const id = await findServiceToken(context);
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

  const accountTokens = new Set(tokens.flatMap(({ id }) => id ?? []));
  const policyId = await putServicePolicy(context, tokenId, accountTokens);

  await attachPolicy(context, policyId);
}

// Without a token of an earlier run, the secrets are of something else.
function refuseForeignSecrets({ name, secrets }: GitHubRepository): void {
  const secret = [CLIENT_ID, CLIENT_SECRET].find((other) => secrets.has(other));

  if (secret !== undefined) {
    throw new Error(
      `${name} on GitHub has a secret ${secret} already, so Soba does not touch it. Delete it, or add --print-secret and put the new one where you want it.`,
    );
  }
}

/*
 * The policy comes after the secret is where it belongs. So an application without the policy says that the secret
 * got lost on the way.
 */
export async function listServiceTokenSteps(
  context: ServerContext,
  { mayPrint, usesGitHub }: DeliveryOptions,
): Promise<readonly Step[]> {
  const { title } = context.server;

  const [application, tokenId, repository] = await Promise.all([
    findApplication(context),
    findServiceToken(context),
    usesGitHub ? findGitHubRepository() : undefined,
  ]);

  if (
    tokenId !== undefined &&
    application?.policies.some((policy) => admitsServiceToken(policy, tokenId)) === true
  ) {
    return [];
  }

  if (tokenId === undefined && repository !== undefined) {
    refuseForeignSecrets(repository);
  }

  if (repository === undefined && !mayPrint) {
    process.stderr.write(
      'CI gets no service token now, because nobody sees its secret here. Sign in to GitHub with gh, or add --print-secret.\n\n',
    );

    return [];
  }

  const delivery =
    repository === undefined
      ? 'Its secret shows here once.'
      : `Its two values go into the secrets of ${repository.name} on GitHub: ${CLIENT_ID} and ${CLIENT_SECRET}.`;

  return [
    {
      change: `The Access service token "${title}", with which CI publishes. ${delivery} It ends after one year.`,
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
