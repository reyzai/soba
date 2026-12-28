import { env } from 'node:process';

import { askSecret, hasPerson } from '#share/terminal.ts';

import type { Right } from './rights.ts';

import { toTokenLink } from './rights.ts';

const VARIABLE = 'CLOUDFLARE_API_TOKEN';

// `fetch` quotes a header that it refuses, and this one is a secret.
const TOKEN = /^[!-~]+$/u;

// The token stays in the memory of this process.
export async function readApiToken(name: string, rights: readonly Right[]): Promise<string> {
  const link = `${toTokenLink(name, rights)}\n`;
  const variable = env[VARIABLE];

  // Each program that this command starts would get it too.
  Reflect.deleteProperty(env, VARIABLE);

  if (variable === undefined && !hasPerson()) {
    throw new Error(
      `Give an API token of Cloudflare in the variable ${VARIABLE}. This link selects its rights:\n${link}`,
    );
  }

  if (variable === undefined) {
    process.stderr.write(
      `Soba needs an API token of your Cloudflare account. This link selects its rights:\n\n${link}\nPress "Continue to summary" and "Create Token" there. Soba keeps the token only until this command ends.\n\n`,
    );
  }

  const token = variable ?? (await askSecret('Paste the token. It does not show here: '));

  if (!TOKEN.test(token)) {
    throw new Error(
      'This is no API token of Cloudflare. A token is one word, without a space or a line break.',
    );
  }

  return token;
}
