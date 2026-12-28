import { access } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';

import type { CommandResult } from '#test/share/share-command.fixture.ts';

import { PERSON_ID, SERVICE_TOKEN } from '#test/share/access-edge.fixture.ts';
import { AccessTeam } from '#test/share/access-team.fixture.ts';
import { CloudflareAccount } from '#test/share/cloudflare-account.fixture.ts';
import { CloudflareNetwork } from '#test/share/cloudflare-network.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const HOST = 'design.example.com';
const FOREIGN_HOST = 'other.example.org';
const FOREIGN_TEAM = 'other.cloudflareaccess.com';

const AUDIENCE = 'audience-of-the-board';
const OTHER_AUDIENCE = 'audience-of-another-application';

const TEMPORARY_REDIRECT = 307;
const NOT_FOUND = 404;
const BAD_GATEWAY = 502;

const SECRETS = ['cf-access-token', 'cf-access-client-id', 'cf-access-client-secret'];

const SENDERS = [
  ['a person', {}],
  ['CI', SERVICE_TOKEN],
] as const;

// What a host answers to the question for its Access application.
type ReadMetadata = (host: string) => Promise<string> | string;

type Serve = (host: string, readMetadata?: ReadMetadata) => void;

type Publish = (
  host: string,
  variables?: Readonly<Record<string, string>>,
) => Promise<CommandResult>;

const it = test
  .extend('network', async ({ task: _task }, { onCleanup }) => {
    const network = await CloudflareNetwork.start(new CloudflareAccount());

    onCleanup(async () => network.close());

    return network;
  })
  .extend('token', async ({ network }) => network.team.signToken(PERSON_ID, AUDIENCE))
  .extend('workspace', async ({ task: _task }, { onCleanup }) => {
    const workspace = await Workspace.create('main');

    onCleanup(async () => workspace.remove());

    await workspace.build('storybook-static', { 'index.json': '{"entries":{}}' });

    return workspace;
  })
  // The hosts that got a secret of the person or of CI, in order.
  .extend('receivers', (): string[] => [])
  .extend('serve', ({ network, receivers }): Serve => (host, readMetadata) => {
    network.serveHost(host, async ({ headers }) => {
      if (SECRETS.some((name) => headers.has(name))) {
        receivers.push(host);
      }

      return new Response(null, {
        headers:
          readMetadata === undefined ? {} : { 'cf-access-metadata': await readMetadata(host) },
        status: NOT_FOUND,
      });
    });
  })
  // An older `cloudflared` believes each host that names the application of the board, so it gives the token.
  .extend('publish', ({ network, token, workspace }): Publish => async (host, variables = {}) => {
    await workspace.signIn(`https://${host}`, token);

    return workspace.run(
      ['--server', `https://${host}`, '--board', 'branch:main', 'web=storybook-static'],
      { ...network.environment, ...variables },
    );
  });

describe.for(SENDERS)('the sign-in of %s', ([, variables]) => {
  it('goes to the server of the team', async ({ network: { team }, publish, receivers, serve }) => {
    serve(HOST, async (host) => team.signMetadata(host, AUDIENCE));
    serve(`pages.${HOST}`, async (host) => team.signMetadata(host, AUDIENCE));

    await publish(HOST, variables);

    expect(receivers).toContain(HOST);
  });

  it('goes to no server that Access does not guard', async ({ publish, receivers, serve }) => {
    serve(FOREIGN_HOST);
    serve(`pages.${FOREIGN_HOST}`);

    const { code, output } = await publish(FOREIGN_HOST, variables);

    expect(receivers).toStrictEqual([]);
    expect(code).toBe(1);
    expect(output).toContain(`Cloudflare Access does not guard ${FOREIGN_HOST}`);
  });

  it('goes to no server that shows the answer of another one', async ({
    network: { team },
    publish,
    receivers,
    serve,
  }) => {
    serve(FOREIGN_HOST, async () => team.signMetadata(HOST, AUDIENCE));
    serve(`pages.${FOREIGN_HOST}`, async () => team.signMetadata(`pages.${HOST}`, AUDIENCE));

    const { output } = await publish(FOREIGN_HOST, variables);

    expect(receivers).toStrictEqual([]);
    expect(output).toContain(`Cloudflare Access answers for ${HOST} in place of ${FOREIGN_HOST}`);
  });

  it('goes to no server that signs the answer itself', async ({
    network: { team },
    publish,
    receivers,
    serve,
  }) => {
    const forger = await AccessTeam.create(team.domain);

    serve(FOREIGN_HOST, async (host) => forger.signMetadata(host, AUDIENCE));
    serve(`pages.${FOREIGN_HOST}`, async (host) => forger.signMetadata(host, AUDIENCE));

    const { output } = await publish(FOREIGN_HOST, variables);

    expect(receivers).toStrictEqual([]);
    expect(output).toContain('signature');
  });

  it('goes to no server whose stories stand behind another application', async ({
    network: { team },
    publish,
    receivers,
    serve,
  }) => {
    serve(HOST, async (host) => team.signMetadata(host, AUDIENCE));
    serve(`pages.${HOST}`, async (host) => team.signMetadata(host, OTHER_AUDIENCE));

    const { output } = await publish(HOST, variables);

    expect(receivers).toStrictEqual([]);
    expect(output).toContain(`pages.${HOST}`);
  });
});

describe.for(SENDERS)('a request with the sign-in of %s', ([, variables]) => {
  it('follows no redirect to another host', async ({ network, publish, receivers, serve }) => {
    const { team } = network;
    const requests: string[] = [];

    serve(`pages.${HOST}`, async (host) => team.signMetadata(host, AUDIENCE));

    network.serveHost(HOST, async ({ headers }) => {
      if (SECRETS.some((name) => headers.has(name))) {
        receivers.push(HOST);
      }

      return new Response(null, {
        headers: {
          'cf-access-metadata': await team.signMetadata(HOST, AUDIENCE),
          location: `https://${FOREIGN_HOST}/`,
        },
        status: TEMPORARY_REDIRECT,
      });
    });

    network.serveHost(FOREIGN_HOST, ({ url }) => {
      requests.push(url);

      return new Response(null, { status: NOT_FOUND });
    });

    await publish(HOST, variables);

    expect(receivers).toStrictEqual([HOST]);
    expect(requests).toStrictEqual([]);
  });

  it.for([`http://${HOST}`, 'http://localhost.example.org', 'http://127.0.0.1.example.org'])(
    'goes to no address without TLS on another computer: %s',
    async (address, { network, token, workspace }) => {
      const args = ['--board', 'branch:main'];

      await workspace.signIn(address, token);

      await workspace.writeFiles({
        'soba.config.json': JSON.stringify({
          server: { address },
          storybooks: [{ app: '.', prefix: 'web' }],
        }),
      });

      const environment = { ...network.environment, ...variables };
      const fromSettings = await workspace.runDelete(args, environment);
      const fromOption = await workspace.runDelete([...args, '--server', address], environment);
      const refusal = 'Write the server as https://<host>';

      expect(fromSettings).toMatchObject({ code: 1 });
      expect(fromSettings.output).toContain(refusal);
      expect(fromOption).toMatchObject({ code: 1 });
      expect(fromOption.output).toContain(refusal);
    },
  );
});

describe('the sign-in of a person', () => {
  it('goes to no server of another team', async ({ network, publish, receivers, serve, token }) => {
    const foreignTeam = await AccessTeam.create(FOREIGN_TEAM);

    network.serveHost(FOREIGN_TEAM, async () => foreignTeam.publishKeys());
    // Anybody can choose the audience in a team of their own.
    serve(FOREIGN_HOST, async (host) => foreignTeam.signMetadata(host, AUDIENCE));
    serve(`pages.${FOREIGN_HOST}`, async (host) => foreignTeam.signMetadata(host, AUDIENCE));

    const { output } = await publish(FOREIGN_HOST);

    expect(receivers).toStrictEqual([]);
    expect(output).toContain(`No sign-in was sent to https://${FOREIGN_HOST}`);
    expect(output).not.toContain(token);
  });

  it('goes to no other application of the team', async ({
    network: { team },
    publish,
    receivers,
    serve,
  }) => {
    serve(HOST, async (host) => team.signMetadata(host, OTHER_AUDIENCE));
    serve(`pages.${HOST}`, async (host) => team.signMetadata(host, OTHER_AUDIENCE));

    const { output } = await publish(HOST);

    expect(receivers).toStrictEqual([]);
    expect(output).toContain('for another server');
  });

  it('is not asked for at a server that Access does not guard', async ({
    network,
    receivers,
    serve,
    token,
    workspace,
  }) => {
    const address = `https://${FOREIGN_HOST}`;

    serve(FOREIGN_HOST);
    serve(`pages.${FOREIGN_HOST}`);

    await workspace.runGit('remote', 'add', 'origin', 'https://example.com/acme/lamps.git');
    await workspace.signInOnLogin(address, token);

    await workspace.writeFiles({
      'soba.config.json': JSON.stringify({
        project: 'lamps',
        server: { address },
        storybooks: [{ app: '.', prefix: 'web' }],
      }),
    });

    const { output } = await workspace.runLink('y', { variables: network.environment });

    expect(receivers).toStrictEqual([]);
    expect(output).toContain(`Cloudflare Access does not guard ${FOREIGN_HOST}`);
    // The login leaves this file.
    await expect(access(workspace.toPath('bin/cloudflared.token'))).rejects.toThrow('ENOENT');
  });
});

it('says that a server gives no answer, and not that the person is not signed in', async ({
  network,
  publish,
}) => {
  network.serveHost(HOST, () => new Response(null, { status: BAD_GATEWAY }));
  network.serveHost(`pages.${HOST}`, () => new Response(null, { status: BAD_GATEWAY }));

  const { output } = await publish(HOST);

  expect(output).toContain(`${HOST} answered ${BAD_GATEWAY}`);
  expect(output).not.toContain('not signed in');
});
