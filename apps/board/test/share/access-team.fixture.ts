import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const KEY_ID = 'team-key';

// A team of Cloudflare Access. It signs with a key of its own.
export class AccessTeam {
  public readonly domain: string;
  readonly #keys: CryptoKeyPair;

  private constructor(domain: string, keys: CryptoKeyPair) {
    this.domain = domain;
    this.#keys = keys;
  }

  public static async create(domain: string): Promise<AccessTeam> {
    return new AccessTeam(domain, await generateKeyPair('RS256', { extractable: true }));
  }

  // The answer at `/cdn-cgi/access/certs`.
  public async publishKeys(): Promise<Response> {
    return Response.json({
      keys: [{ ...(await exportJWK(this.#keys.publicKey)), alg: 'RS256', kid: KEY_ID }],
    });
  }

  // What Access says about the application in front of a host.
  public async signMetadata(hostname: string, audience: string): Promise<string> {
    return new SignJWT({ aud: audience, auth_domain: this.domain, hostname, type: 'match' })
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .setIssuedAt()
      .sign(this.#keys.privateKey);
  }

  // The token of a person who signed in to an application.
  public async signToken(personId: string, audience: string): Promise<string> {
    return new SignJWT({ email: 'alice@example.com', sub: personId })
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .setAudience([audience])
      .setExpirationTime('1d')
      .setIssuer(`https://${this.domain}`)
      .sign(this.#keys.privateKey);
  }
}
