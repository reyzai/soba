import { spawn } from 'node:child_process';
import { once } from 'node:events';

import { openAccessSession } from './access.ts';
import { toProgramEnvironment } from './program-environment.ts';

async function openLogin(address: string): Promise<void> {
  // The login prints the token on its standard output, and what the person has to do on the other.
  const login = spawn('cloudflared', ['access', 'login', '--quiet', address], {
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
export async function signIn(address: string): Promise<void> {
  try {
    await openAccessSession(address);
  } catch {
    await openLogin(address);
    await openAccessSession(address);
  }
}
