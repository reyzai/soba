import { env } from 'node:process';

import { askSecret, hasPerson } from '#share/terminal.ts';

const VARIABLE = 'CLOUDFLARE_API_TOKEN';

const WHO =
  'A Super Administrator of the account can make one, and so can a member with the role API Token Provisioning.';

// The token stays in the memory of this process. The link opens the page for a new one.
export async function readApiToken(link: string): Promise<string> {
  const variable = env[VARIABLE] ?? '';

  // Each program that this command starts would get it too.
  Reflect.deleteProperty(env, VARIABLE);

  if (variable === '' && !hasPerson()) {
    throw new Error(
      `The variable ${VARIABLE} is missing or empty. Put an API token of Cloudflare into it. ${WHO} This link selects its rights:\n${link}\n`,
    );
  }

  if (variable !== '') {
    return variable;
  }

  process.stderr.write(
    [
      'Soba works in your own Cloudflare account, so it needs an API token of it. That is a key for this one task.\n',
      '1. Open this link, and sign in to Cloudflare or sign up. Choose the account of your domain:\n',
      `${link}\n`,
      '2. Press "Review token", then "Create token". The rights are selected already.',
      '3. Copy the token, and paste it here.\n',
      `${WHO} Soba keeps the token only until this command ends.\n\n`,
    ].join('\n'),
  );

  return askSecret('Paste the token. It does not show here: ');
}
