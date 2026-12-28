import pRetry from 'p-retry';

import { UnavailableError } from '#share/unavailable-error.ts';

import type { AskHost } from './ask-host.ts';
import type { ServerContext, TeamServer } from './team-server.ts';

import { findApplication } from './access-application.ts';
import { isSentToLogin, readHostAccess } from './access-metadata.ts';
import { askHost, askHostAtCloudflare } from './ask-host.ts';

const FIRST_WAIT_MS = 2000;
const LONGEST_WAIT_MS = 10_000;
const MINUTE_MS = 60_000;

// The server answers as it must, but nothing answers at the address that this computer has.
class OldAddressError extends Error {
  public override readonly name = 'OldAddressError';
}

// Asks both hosts as a stranger.
async function checkHosts(
  { host, pagesHost, teamDomain }: TeamServer,
  audience: string,
  ask: AskHost,
): Promise<void> {
  await Promise.all(
    [host, pagesHost].map(async (name) => {
      const access = await readHostAccess(name, ask);

      if (access.audience !== audience || access.teamDomain !== teamDomain) {
        throw new Error(`Another Access application guards ${name}.`);
      }

      if (!(await isSentToLogin(name, teamDomain, ask))) {
        throw new Error(`${name} does not send a stranger to the login page.`);
      }
    }),
  );
}

async function isReached(server: TeamServer, audience: string): Promise<boolean> {
  try {
    await checkHosts(server, audience, askHost);

    return true;
  } catch {
    return false;
  }
}

async function checkOnce(server: TeamServer, audience: string): Promise<void> {
  if (await isReached(server, audience)) {
    return;
  }

  await checkHosts(server, audience, askHostAtCloudflare);

  try {
    // The certificate can come between the two, so this computer gets a second try.
    await checkHosts(server, audience, askHost);
  } catch (error) {
    if (error instanceof UnavailableError) {
      throw new OldAddressError(`This computer does not reach ${server.host}.`, { cause: error });
    }

    // Another answer can come from a server that lets a stranger in, so it is never a pass.
    throw new Error(
      `Cloudflare guards ${server.host}, but this computer gets another answer. It can have an old address.`,
      { cause: error },
    );
  }
}

function describeOldAddress({ host }: TeamServer): string {
  return [
    `\nThis computer does not reach it yet. It still has an old address for ${host}, or its VPN or network has.`,
    'After a change of nameservers, that can take up to a day. This can help:',
    '  - Turn off the VPN, or use another network, such as the one of your phone.',
    '  - On a Mac, forget the old addresses: sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder',
    'You need not run this command again.\n',
  ].join('\n');
}

// Makes sure that a stranger gets only the login page of the team, and says that the server is ready.
export async function checkServer(context: ServerContext, timeLimitMs: number): Promise<void> {
  const { server } = context;
  const { aud: audience = '' } = (await findApplication(context)) ?? {};
  let oldAddress = '';

  try {
    await pRetry(
      async () => {
        try {
          await checkOnce(server, audience);
        } catch (error) {
          // `pRetry` gives up at a `TypeError`, and `fetch` throws one for a host that is not there yet.
          throw error instanceof TypeError ? new Error(error.message, { cause: error }) : error;
        }
      },
      {
        maxRetryTime: timeLimitMs,
        maxTimeout: LONGEST_WAIT_MS,
        minTimeout: FIRST_WAIT_MS,
        onFailedAttempt: ({ attemptNumber, error }) => {
          if (attemptNumber === 1 && !(error instanceof OldAddressError)) {
            process.stderr.write(
              `${error.message} Soba looks again for up to ${Math.ceil(timeLimitMs / MINUTE_MS)} minutes.\n`,
            );
          }
        },
        retries: Number.POSITIVE_INFINITY,
        shouldRetry: ({ error }) => !(error instanceof OldAddressError),
      },
    );
  } catch (error) {
    if (!(error instanceof OldAddressError)) {
      throw new Error(
        'Everything is made, but the last check did not pass. Run the same command again later. It only checks then.',
        { cause: error },
      );
    }

    oldAddress = describeOldAddress(server);
  }

  process.stderr.write(`\nThe server is ready: ${server.address}\n${oldAddress}`);
}
