import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { callCloudflare } from './call-cloudflare.ts';

const RIGHT = 'Access: Organizations, Identity Providers, and Groups Write';

// A new organization has only this one, and it lets in nobody but the members of the Cloudflare account.
const MEMBER_LOGIN = 'cloudflare';

async function hasLoginMethod({ client, server }: ServerContext): Promise<boolean> {
  const methods = await callCloudflare(RIGHT, async () =>
    Array.fromAsync(client.zeroTrust.identityProviders.list({ account_id: server.accountId })),
  );

  return methods.some(({ type }) => type !== MEMBER_LOGIN);
}

export async function findLoginMethodStep(context: ServerContext): Promise<Step | undefined> {
  if (await hasLoginMethod(context)) {
    return undefined;
  }

  const { client, server } = context;

  return {
    change:
      'The login method One-time PIN: a person signs in with a code from an email. You can add Google, Okta or another login later, in the Zero Trust dashboard.',
    run: async () => {
      if (await hasLoginMethod(context)) {
        return;
      }

      await callCloudflare(RIGHT, async () =>
        client.zeroTrust.identityProviders.create({
          account_id: server.accountId,
          config: {},
          name: 'One-time PIN',
          type: 'onetimepin',
        }),
      );
    },
  };
}
