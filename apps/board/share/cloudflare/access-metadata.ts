import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose';
import { z } from 'zod';

import { UnavailableError } from '#share/unavailable-error.ts';

import type { AskHost } from './ask-host.ts';

import { askHost } from './ask-host.ts';

// One label, so the keys come from Cloudflare and from no other website.
const TEAM_DOMAIN = /^[\da-z-]+\.cloudflareaccess\.com$/iu;

const CLAIMS = z.object({
  aud: z.string(),
  auth_domain: z.string().regex(TEAM_DOMAIN),
  hostname: z.string(),
  type: z.literal('match'),
});

const FOUND = 302;
const SEE_OTHER = 303;
const TEMPORARY_REDIRECT = 307;
const TOO_MANY_REQUESTS = 429;
const INTERNAL_SERVER_ERROR = 500;
const REDIRECTS = new Set([FOUND, SEE_OTHER, TEMPORARY_REDIRECT]);

// What Access says about the application in front of a host.
export interface HostAccess {
  readonly audience: string;
  readonly teamDomain: string;
}

// Access signs its answer with a key of the team, so no host can say that it is another one.
export async function readHostAccess(host: string, ask: AskHost = askHost): Promise<HostAccess> {
  // Asks as `cloudflared` does. Access answers this question itself, before a sign-in.
  const { headers, status } = await ask(host, {
    headers: { 'cf-access-metadata-request': 'true' },
    method: 'HEAD',
  });

  const token = headers.get('cf-access-metadata');

  if (token === null) {
    // Cloudflare can fail or limit the requests before Access answers.
    throw status >= INTERNAL_SERVER_ERROR || status === TOO_MANY_REQUESTS
      ? new UnavailableError(`https://${host} answered ${status}.`)
      : new Error(`Cloudflare Access does not guard ${host}.`);
  }

  const { auth_domain: teamDomain } = CLAIMS.parse(decodeJwt(token));
  const keys = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));

  const { payload } = await jwtVerify(token, keys, {
    algorithms: ['RS256'],
    // The answer has no end, so its age counts.
    clockTolerance: '5 minutes',
    maxTokenAge: '10 minutes',
  });

  const { aud: audience, hostname } = CLAIMS.parse(payload);

  // Access leaves out the port.
  if (hostname !== new URL(`https://${host}`).hostname) {
    throw new Error(`Cloudflare Access answers for ${hostname} in place of ${host}.`);
  }

  return { audience, teamDomain };
}

// A person without a sign-in gets the login page of the team, and nothing of the board.
export async function isSentToLogin(
  host: string,
  teamDomain: string,
  ask: AskHost,
): Promise<boolean> {
  const { headers, status } = await ask(host, { method: 'GET' });
  const location = headers.get('location');

  return (
    REDIRECTS.has(status) &&
    location !== null &&
    new URL(location, `https://${host}`).hostname === teamDomain
  );
}
