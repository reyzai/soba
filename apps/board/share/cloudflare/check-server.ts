import pRetry from 'p-retry';

import type { ServerContext, TeamServer } from './team-server.ts';

import { findApplication } from './access-application.ts';
import { isSentToLogin, readHostAccess } from './access-metadata.ts';

const FIRST_WAIT_MS = 2000;
const LONGEST_WAIT_MS = 10_000;

async function checkHost(host: string, audience: string, teamDomain: string): Promise<void> {
  const access = await readHostAccess(host);

  if (access.audience !== audience || access.teamDomain !== teamDomain) {
    throw new Error(`Another Access application guards ${host}.`);
  }

  if (!(await isSentToLogin(host, teamDomain))) {
    throw new Error(`${host} does not send a stranger to the login page.`);
  }
}

async function checkHosts(
  { host, pagesHost, teamDomain }: TeamServer,
  audience: string,
): Promise<void> {
  await Promise.all([
    checkHost(host, audience, teamDomain),
    checkHost(pagesHost, audience, teamDomain),
  ]);
}

// Asks both hosts as a stranger. A new host answers only when its certificate is there.
export async function checkServer(context: ServerContext, timeLimitMs: number): Promise<void> {
  const { server } = context;
  const application = await findApplication(context);

  try {
    await pRetry(
      async () => {
        try {
          await checkHosts(server, application?.aud ?? '');
        } catch (error) {
          // `pRetry` gives up at a `TypeError`, and `fetch` throws one for a host that is not there yet.
          throw new Error(error instanceof Error ? error.message : String(error), { cause: error });
        }
      },
      {
        maxRetryTime: timeLimitMs,
        maxTimeout: LONGEST_WAIT_MS,
        minTimeout: FIRST_WAIT_MS,
        retries: Number.POSITIVE_INFINITY,
      },
    );
  } catch (error) {
    throw new Error(
      `Everything is made, but ${server.host} and ${server.pagesHost} do not answer as they must yet. A new certificate can take some minutes. A computer that asked for a hostname before it existed can remember for up to 30 minutes that it does not exist. Run the same command again later. It only checks then.`,
      { cause: error },
    );
  }
}
