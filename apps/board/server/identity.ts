import { env } from 'cloudflare:workers';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';

const MS_PER_SECOND = 1000;

export interface Person {
  readonly email: string;
  readonly id: string;
  readonly name: string;
  readonly photo: string | undefined;
}

export interface PersonIdentity {
  // The person is signed in for as long as their token holds.
  readonly expiresAt: number;
  readonly kind: 'person';
  readonly person: Person;
}

export type Identity = PersonIdentity | { readonly kind: 'ci' };

// The claims of the identity provider itself. Access drops them when they grow.
const CUSTOM_CLAIMS = z.object({
  name: z.string().optional(),
  picture: z.string().optional(),
});

const PERSON_CLAIMS = z.object({
  custom: CUSTOM_CLAIMS.optional(),
  email: z.email().toLowerCase(),
  exp: z.number(),
  // Access gives each email address of the account one ID, and keeps it.
  sub: z.string().min(1),
});

// A service token has no email. Its token holds its client ID instead.
const SERVICE_CLAIMS = z.object({ common_name: z.string().min(1) });

const ACCESS_CLAIMS = z.union([PERSON_CLAIMS, SERVICE_CLAIMS]);

// The set keeps the keys of the team in the isolate, and fetches them again for an unknown key ID.
const accessKeys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', env.ACCESS_TEAM_DOMAIN));

function toIdentity(claims: z.infer<typeof ACCESS_CLAIMS>): Identity {
  if (!('email' in claims)) {
    return { kind: 'ci' };
  }

  const { custom, email, exp, sub } = claims;
  const [localPart = email] = email.split('@');

  return {
    expiresAt: exp * MS_PER_SECOND,
    kind: 'person',
    person: { email, id: sub, name: custom?.name ?? localPart, photo: custom?.picture },
  };
}

// Answers nothing for a request without a token that Access signed for this application.
export async function verifyAccessToken({ headers }: Request): Promise<Identity | undefined> {
  const token = headers.get('cf-access-jwt-assertion') ?? '';

  try {
    const { payload } = await jwtVerify(token, accessKeys, {
      algorithms: ['RS256'],
      // An empty string turns this check of jose off, and a list never does.
      audience: [env.ACCESS_AUDIENCE],
      issuer: env.ACCESS_TEAM_DOMAIN,
      requiredClaims: ['exp'],
    });

    const claims = ACCESS_CLAIMS.safeParse(payload);

    return claims.success ? toIdentity(claims.data) : undefined;
  } catch {
    return undefined;
  }
}
