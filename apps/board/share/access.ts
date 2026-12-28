import { decodeJwt } from 'jose';
import { env } from 'node:process';
import { z } from 'zod';

import { readOutput } from './run-program.ts';

const PERSON_CLAIMS = z.object({ sub: z.string() });

interface AccessSession {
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

// Cloudflare Access knows CI by its service token, and a person by the token that `cloudflared` keeps.
export async function openAccessSession(address: string): Promise<AccessSession> {
  const { CF_ACCESS_CLIENT_ID: clientId, CF_ACCESS_CLIENT_SECRET: clientSecret } = env;

  if (clientId !== undefined && clientSecret !== undefined) {
    return { headers: toServiceHeaders(clientId, clientSecret), personId: undefined };
  }

  try {
    // A version manager takes the program from a file in the folder, and an agent opens projects of other people.
    const token = await readOutput('cloudflared', ['access', 'token', `-app=${address}`], '/');
    // The server checks the token. Here it only says which boards to ask for.
    const { sub: personId } = PERSON_CLAIMS.parse(decodeJwt(token));

    return { headers: new Headers({ 'cf-access-token': token }), personId };
  } catch {
    // A computer without `cloudflared` has no token either. The caught error can quote the token.
    throw new Error(
      `You are not signed in. Install cloudflared, then run: cloudflared access login ${address}`,
    );
  }
}
