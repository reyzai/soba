import type { ServerContext } from './team-server.ts';

import { callCloudflare } from './call-cloudflare.ts';

const SCHEME = /^https?:\/\//u;

// A `*` stands only at the start of the host.
function matchesHost(pattern: string, host: string): boolean {
  const [name = ''] = pattern.replace(SCHEME, '').split('/', 1);

  return name.startsWith('*') ? host.endsWith(name.slice(1)) : name === host;
}

/*
 * Cloudflare asks a route before the Worker that has the hostname. So a route of another Worker would get the
 * requests of the server, with the sign-in of each person.
 */
export async function refuseWorkerRoutes(
  { client, server }: ServerContext,
  worker: string,
): Promise<void> {
  const routes = await callCloudflare('Workers Routes Read', async () =>
    Array.fromAsync(client.workers.routes.list({ zone_id: server.zoneId })),
  );

  const hosts = [server.host, server.pagesHost];

  for (const host of hosts) {
    // A route without a Worker takes the host out of each wider one.
    const isLeftOut = routes.some(
      ({ pattern, script }) => script === undefined && pattern === `${host}/*`,
    );

    const route = routes.find(
      ({ pattern, script }) =>
        script !== undefined &&
        script !== worker &&
        matchesHost(pattern, host) &&
        !(isLeftOut && pattern.startsWith('*')),
    );

    if (route !== undefined) {
      throw new Error(
        `The route "${route.pattern}" gives the requests for ${host} to the Worker "${route.script}", so they would not reach Soba. Delete the route. When other hosts need it, keep it and add ${hosts.map((name) => `"${name}/*"`).join(' and ')} without a Worker to the routes of the zone ${server.zoneName}.`,
      );
    }
  }
}
