import type { JWTPayload } from 'jose';

import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const KEY_ID = 'access-key';

interface TokenSigner {
  // The answer to a request for the public keys, as Access gives it at `/cdn-cgi/access/certs`.
  readonly publicKeys: string;
  readonly signToken: (issuer: string, claims: JWTPayload) => Promise<string>;
}

// Signs tokens as Access does. The key is new at each call and stays in the memory of this process.
export async function createTokenSigner(audience: string): Promise<TokenSigner> {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const key = await exportJWK(publicKey);

  return {
    publicKeys: JSON.stringify({ keys: [{ ...key, alg: 'RS256', kid: KEY_ID }] }),
    signToken: async (issuer, claims) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
        .setAudience([audience])
        .setExpirationTime('7d')
        .setIssuer(issuer)
        .sign(privateKey),
  };
}
