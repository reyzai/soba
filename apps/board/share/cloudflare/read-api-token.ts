import { env } from 'node:process';

import { askSecret, hasPerson } from '#share/terminal.ts';

import type { Right } from './rights.ts';

import { toTokenLink } from './rights.ts';

const VARIABLE = 'CLOUDFLARE_API_TOKEN';

// `fetch` quotes a header that it refuses, and this one is a secret.
const TOKEN = /^[!-~]+$/u;

const WHO =
  'A Super Administrator of the account can make one, and so can a member with the role API Token Provisioning.';

// The token stays in the memory of this process.
export async function readApiToken(name: string, rights: readonly Right[]): Promise<string> {
  const link = `${toTokenLink(name, rights)}\n`;
  const variable = env[VARIABLE] ?? '';

  // Each program that this command starts would get it too.
  Reflect.deleteProperty(env, VARIABLE);

  if (variable === '' && !hasPerson()) {
    throw new Error(
      `The variable ${VARIABLE} is missing or empty. Put an API token of Cloudflare into it. ${WHO} This link selects its rights:\n${link}`,
    );
  }

  if (variable === '') {
    process.stderr.write(
      `Soba needs an API token of your Cloudflare account. ${WHO} This link selects its rights:\n\n${link}\nPress "Review token" and "Create token" there. Soba keeps the token only until this command ends.\n\n`,
    );
  }

  const token =
    variable === '' ? await askSecret('Paste the token. It does not show here: ') : variable;

  if (!TOKEN.test(token)) {
    throw new Error(
      'This is no API token of Cloudflare. A token is one word, without a space or a line break.',
    );
  }

  return token;
}
