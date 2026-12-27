import type { JSONWebKeySet, JWTPayload } from 'jose';

import { env } from 'cloudflare:workers';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

export const ACCESS_KEYS_URL = `${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`;

const KEY_ID = 'access-key';

const accessKey = await generateKeyPair('RS256');
const foreignKey = await generateKeyPair('RS256');

// The claims that Access puts into the token of a person of the team.
export const ALICE = {
  custom: { name: 'Alice Adams', picture: 'https://photos.example/alice.jpg' },
  email: 'alice@example.com',
  sub: '7335d417-61da-459d-899c-0a01c76a2f94',
};

export const BOB = {
  custom: { name: 'Bob Brown' },
  email: 'bob@example.com',
  sub: '1b0c9a52-3f0e-4a57-9a70-5d6f5d6c2b11',
};

// Access names a service token by its client ID, and gives it no email and an empty subject.
export const CI = { common_name: 'ci.access', sub: '' };

// The name of a live board ends with a hash of its git branch.
export const ALICES_BOARD = `live:${ALICE.sub}:0123456789abcdef`;
export const BOBS_BOARD = `live:${BOB.sub}:0123456789abcdef`;

export async function readAccessKeys(): Promise<JSONWebKeySet> {
  const key = await exportJWK(accessKey.publicKey);

  return { keys: [{ ...key, alg: 'RS256', kid: KEY_ID }] };
}

interface TokenOptions {
  readonly audience?: string;
  readonly expiresAt?: string;
  readonly issuer?: string;
}

async function signToken(
  key: CryptoKey,
  claims: JWTPayload,
  {
    audience = env.ACCESS_AUDIENCE,
    expiresAt = '1h',
    issuer = env.ACCESS_TEAM_DOMAIN,
  }: TokenOptions,
): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
    .setAudience([audience])
    .setExpirationTime(expiresAt)
    .setIssuedAt()
    .setIssuer(issuer)
    .sign(key);
}

export async function signAccessToken(
  claims: JWTPayload,
  options: TokenOptions = {},
): Promise<string> {
  return signToken(accessKey.privateKey, claims, options);
}

export async function signForeignToken(claims: JWTPayload): Promise<string> {
  return signToken(foreignKey.privateKey, claims, {});
}
