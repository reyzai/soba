import type { Step } from './step.ts';
import type { ServerContext } from './team-server.ts';

import { listApplications } from './access-application.ts';
import { refuseOpeningByLogin } from './access-guard.ts';
import { readAccessGroups } from './access-rules.ts';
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

// Looks at each application of the account, because each one can take the new login method.
async function refuseOpeningOthers(context: ServerContext): Promise<void> {
  refuseOpeningByLogin(await listApplications(context), await readAccessGroups(context));
}

export async function findLoginMethodStep(context: ServerContext): Promise<Step | undefined> {
  if (await hasLoginMethod(context)) {
    return undefined;
  }

  await refuseOpeningOthers(context);

  const { client, server } = context;

  return {
    change:
      'The login method One-time PIN for the whole account: a person signs in with a code from an email. Each Access application without chosen login methods offers it too, and its policies still say who gets in. You can add Google, Okta or another login later, in the Zero Trust dashboard.',
    run: async () => {
      if (await hasLoginMethod(context)) {
        return;
      }

      await refuseOpeningOthers(context);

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
