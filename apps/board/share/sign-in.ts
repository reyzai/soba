import { spawn } from 'node:child_process';
import { once } from 'node:events';

import type { AccessSession } from './access.ts';

import { openAccessSession, requirePersonId } from './access.ts';
import { MissingSignInError } from './missing-sign-in-error.ts';
import { toProgramEnvironment } from './program-environment.ts';

async function openLogin(address: string): Promise<void> {
  // The login prints the token on its standard output, and what the person has to do on the other.
  const login = spawn('cloudflared', ['access', 'login', '--quiet', address], {
    // No file of the project chooses the version here.
    cwd: '/',
    env: toProgramEnvironment(),
    stdio: ['ignore', 'ignore', 2],
  });

  try {
    await once(login, 'close');
  } catch {
    throw new Error('cloudflared is missing. Install it, and run this command again.');
  }
}

// Opens the login page in the browser of a person whose sign-in ended.
export async function signIn(address: string): Promise<AccessSession> {
  try {
    return await openAccessSession(address);
  } catch (error) {
    // The login page of a server that Access does not prove could be one of a stranger.
    if (!(error instanceof MissingSignInError)) {
      throw error;
    }

    await openLogin(address);

    return openAccessSession(address);
  }
}

// For a command that only a person runs.
export async function signInPerson(address: string): Promise<void> {
  requirePersonId(await signIn(address));
}
