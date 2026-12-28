import { toPagesOrigin } from '@soba/bridge/origins';
import { decodeJwt } from 'jose';
import { env } from 'node:process';
import { z } from 'zod';

import type { HostAccess } from './cloudflare/access-metadata.ts';

import { readHostAccess } from './cloudflare/access-metadata.ts';
import { MissingSignInError } from './missing-sign-in-error.ts';
import { readOutput } from './run-program.ts';
import { UnavailableError } from './unavailable-error.ts';

// The claims of Access say for which server the token is, and which boards of the person to ask for.
const PERSON_CLAIMS = z.object({ aud: z.array(z.string()), iss: z.string(), sub: z.string() });

type PersonClaims = z.infer<typeof PERSON_CLAIMS>;

interface PersonToken {
  readonly claims: PersonClaims;
  readonly headers: Headers;
}

export interface AccessSession {
  readonly headers: Headers;
  // CI is no person.
  readonly personId: string | undefined;
}

// `Headers` quotes a value that it refuses, and a value here is a secret.
function toServiceHeaders(clientId: string, clientSecret: string): Headers {
  try {
    return new Headers({
      'cf-access-client-id': clientId,
      'cf-access-client-secret': clientSecret,
    });
  } catch {
    throw new Error(
      'CF_ACCESS_CLIENT_ID or CF_ACCESS_CLIENT_SECRET has a character that no header can hold, such as a line break.',
    );
  }
}

// An agent sees the message alone, so the reason stands in it.
function createRefusal(address: string, reason: string): Error {
  return new Error(
    `No sign-in was sent to ${address}. ${reason} Check that it is the server of your team.`,
  );
}

// The application of Access in front of the board and its pages, as Access itself signs it for these two hosts.
async function readServerAccess(address: string): Promise<HostAccess> {
  const pagesAddress = toPagesOrigin(address);

  const [board, pages] = await Promise.all([
    readHostAccess(new URL(address).host),
    readHostAccess(new URL(pagesAddress).host),
  ]);

  if (board.audience !== pages.audience || board.teamDomain !== pages.teamDomain) {
    throw new Error(`Another Access application guards ${pagesAddress}.`);
  }

  return board;
}

/*
 * The address can come from the repository of a stranger. Undefined for a server on this computer, where no Access
 * stands. The settings take `http:` for this computer alone.
 */
async function confirmAccess(address: string): Promise<HostAccess | undefined> {
  if (address.startsWith('http:')) {
    return undefined;
  }

  try {
    return await readServerAccess(address);
  } catch (error) {
    throw error instanceof UnavailableError
      ? error
      : createRefusal(address, error instanceof Error ? error.message : String(error));
  }
}

async function readPersonToken(address: string): Promise<PersonToken> {
  try {
    // A version manager takes the program from a file in the folder, and an agent opens projects of other people.
    const token = await readOutput('cloudflared', ['access', 'token', `-app=${address}`], '/');

    return {
      // The server checks the signature.
      claims: PERSON_CLAIMS.parse(decodeJwt(token)),
      headers: new Headers({ 'cf-access-token': token }),
    };
  } catch {
    // A computer without `cloudflared` has no token either. The caught error can quote the token.
    throw new MissingSignInError(
      `You are not signed in. Install cloudflared, then run: cloudflared access login ${address}`,
    );
  }
}

/*
 * The audience alone proves nothing, because anybody can choose one in a team of their own. A server on this computer
 * signs its tokens itself, so a token of a team never goes to one.
 */
function isTokenFor({ aud, iss }: PersonClaims, address: string, access?: HostAccess): boolean {
  return access === undefined
    ? iss === address
    : iss === `https://${access.teamDomain}` && aud.includes(access.audience);
}

/*
 * Cloudflare Access knows CI by its service token, and a person by the token that `cloudflared` keeps. Neither goes to a
 * host before Access proves that it guards this host.
 */
export async function openAccessSession(address: string): Promise<AccessSession> {
  const { CF_ACCESS_CLIENT_ID: clientId, CF_ACCESS_CLIENT_SECRET: clientSecret } = env;
  const access = await confirmAccess(address);

  if (clientId !== undefined && clientSecret !== undefined) {
    return { headers: toServiceHeaders(clientId, clientSecret), personId: undefined };
  }

  const { claims, headers } = await readPersonToken(address);

  // `cloudflared` before 2026.8.0 believes a host that names the application of somebody else.
  if (!isTokenFor(claims, address, access)) {
    throw createRefusal(
      address,
      'The one that cloudflared gave is for another server. Update cloudflared to 2026.8.0 or later.',
    );
  }

  return { headers, personId: claims.sub };
}

// Only a person has a live board.
export function requirePersonId({ personId }: AccessSession): string {
  if (personId === undefined) {
    throw new Error(
      'This command runs as CI, because the shell has a service token of Cloudflare Access. CI has no live board, so it runs `soba publish` with the board of a branch: --board branch:<git branch>. A person runs this first: unset CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET',
    );
  }

  return personId;
}
