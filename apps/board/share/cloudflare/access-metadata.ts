import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose';
import { z } from 'zod';

// One label, so the keys come from Cloudflare and from no other website.
const TEAM_DOMAIN = /^[\da-z-]+\.cloudflareaccess\.com$/iu;

const CLAIMS = z.object({
  aud: z.string(),
  auth_domain: z.string().regex(TEAM_DOMAIN),
  hostname: z.string(),
  type: z.literal('match'),
});

// A host without an answer would hold the command longer than its time limit.
const ANSWER_TIME_MS = 10_000;

const FOUND = 302;
const SEE_OTHER = 303;
const TEMPORARY_REDIRECT = 307;
const REDIRECTS = new Set([FOUND, SEE_OTHER, TEMPORARY_REDIRECT]);

// What Access says about the application in front of a host.
interface HostAccess {
  readonly audience: string;
  readonly teamDomain: string;
}

/*
 * Asks as `cloudflared` does. Access answers this question itself, before a sign-in, and signs the answer with a
 * key of the team.
 */
export async function readHostAccess(host: string): Promise<HostAccess> {
  const { headers } = await fetch(`https://${host}/`, {
    headers: { 'cf-access-metadata-request': 'true' },
    method: 'HEAD',
    redirect: 'manual',
    signal: AbortSignal.timeout(ANSWER_TIME_MS),
  });

  const token = headers.get('cf-access-metadata');

  if (token === null) {
    throw new Error(`Cloudflare Access does not guard ${host}.`);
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

  if (hostname !== host) {
    throw new Error(`Cloudflare Access answers for ${hostname} in place of ${host}.`);
  }

  return { audience, teamDomain };
}

// A person without a sign-in gets the login page of the team, and nothing of the board.
export async function isSentToLogin(host: string, teamDomain: string): Promise<boolean> {
  const { headers, status } = await fetch(`https://${host}/`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(ANSWER_TIME_MS),
  });

  const location = headers.get('location');

  return (
    REDIRECTS.has(status) &&
    location !== null &&
    new URL(location, `https://${host}`).hostname === teamDomain
  );
}
