import { describe, expect } from 'vitest';

import type { CloudflareAccount } from '#test/share/cloudflare-account.fixture.ts';

import { API_TOKEN } from '#test/share/cloudflare-account.fixture.ts';
import { HOST, it, NAME, PAGES_HOST, SETUP } from '#test/share/setup-scene.fixture.ts';

const ADDRESS = `https://${HOST}`;

const SETTINGS = JSON.stringify({
  server: { address: ADDRESS },
  storybooks: [{ app: '.', prefix: 'web' }],
});

const POLICY = {
  decision: 'allow',
  id: 'b8a1c0de-0000-4000-8000-000000000001',
  include: [{ email_domain: { domain: 'example.com' } }],
  name: 'Team',
};

const WORKER = { annotations: {}, hasOwnAddress: false, hasPreviews: false, settings: {} };

// A team made these by hand, so each one has a name of its own.
function addServerMadeByHand(account: CloudflareAccount): void {
  account.applications.push({
    aud: 'audience-of-the-team',
    destinations: [{ uri: HOST }, { uri: PAGES_HOST }],
    id: 'b8a1c0de-0000-4000-8000-000000000002',
    name: 'Boards',
    policies: [POLICY],
  });

  account.buckets.set('pages', { files: ['web/index.html'], isPublic: false, name: 'pages' });

  account.scripts.set('boards', {
    ...WORKER,
    bindings: [
      { name: 'BOARD_ORIGIN', text: ADDRESS, type: 'plain_text' },
      { bucket_name: 'pages', name: 'STORIES', type: 'r2_bucket' },
    ],
  });

  account.attachHost(HOST, 'boards');
  account.attachHost(PAGES_HOST, 'boards');
}

// It changes the package, so no other test runs beside it.
describe('npx -y @reyzai/soba@latest deploy', () => {
  it('brings a new version to the server, with a token of fewer rights', async ({
    account,
    project,
    soba,
  }) => {
    await project.run(SETUP);
    account.writes.length = 0;

    account.rights = new Set([
      'Access: Apps and Policies Read',
      'Access: Organizations, Identity Providers, and Groups Read',
      'Workers R2 Storage Read',
      'Workers Routes Read',
      'Workers Scripts Write',
      'Zone Read',
    ]);

    await soba.changeClient(account.teamDomain);

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain(`The server is ready: ${ADDRESS}`);
    expect(output).not.toContain(API_TOKEN);
    expect(code).toBe(0);
    expect(account.faults).toStrictEqual([]);
    expect(account.openHosts).toStrictEqual([]);

    expect(account.writes).toStrictEqual([
      `POST workers/scripts/${NAME}/assets-upload-session`,
      'POST workers/assets/upload',
      `PUT workers/scripts/${NAME}`,
      `POST workers/scripts/${NAME}/subdomain`,
    ]);
  });
});

describe.concurrent('npx -y @reyzai/soba@latest deploy without a new version', () => {
  it('changes nothing after soba setup', async ({ account, project }) => {
    await project.run(SETUP);
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain('has this version and your settings already');
    expect(code).toBe(0);
    expect(account.writes).toStrictEqual([]);
  });

  it('attaches a host that is missing', async ({ account, project }) => {
    await project.run(SETUP);
    account.domains.length = 0;
    account.dnsRecords.length = 0;
    account.writes.length = 0;

    const { code } = await project.run(['deploy']);

    expect(code).toBe(0);
    expect(account.writes).toStrictEqual(['PUT workers/domains', 'PUT workers/domains']);
    expect(account.openHosts).toStrictEqual([]);
  });

  it('leaves the hosts closed when nothing guards them', async ({ account, project }) => {
    await project.run(SETUP);
    account.applications = [];
    account.domains.length = 0;
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain(`No Access application guards ${HOST}`);
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('npx -y @reyzai/soba@latest deploy in an account that changed', () => {
  const route = { pattern: `${HOST}/*`, script: 'website' };

  it.for([{ hasHosts: true }, { hasHosts: false }])(
    'stops at a route of another Worker, with %j',
    async ({ hasHosts }, { account, project }) => {
      await project.run(SETUP);
      account.routes.push(route);
      account.writes.length = 0;

      if (!hasHosts) {
        account.domains.length = 0;
        account.dnsRecords.length = 0;
      }

      const { code, output } = await project.run(['deploy']);

      expect(output).toContain(`gives the requests for ${HOST} to the Worker "website"`);
      expect(code).toBe(1);
      expect(account.writes).toStrictEqual([]);
    },
  );

  it.for([{ command: 'deploy' }, { command: 'setup --yes' }])(
    'looks at the routes again before a host exists, with %j',
    async ({ command }, { account, project }) => {
      await project.run(SETUP);
      account.domains.length = 0;
      account.dnsRecords.length = 0;
      account.writes.length = 0;

      const { bindings = [] } = account.scripts.get(NAME) ?? {};

      // Without its tag, the Worker gets this version again. Somebody makes the route meanwhile.
      account.scripts.set(NAME, { ...WORKER, bindings });

      account.onWrite(() => {
        account.routes.push(route);
      });

      const { code, output } = await project.run(command.split(' '));

      expect(output).toContain(`gives the requests for ${HOST} to the Worker "website"`);
      expect(code).toBe(1);
      expect(account.writes).toContain(`PUT workers/scripts/${NAME}`);
      expect(account.domains).toStrictEqual([]);
    },
  );

  it('goes on with a route of its own Worker', async ({ account, project }) => {
    await project.run(SETUP);
    account.routes.push({ ...route, script: NAME });

    const { code } = await project.run(['deploy']);

    expect(code).toBe(0);
  });

  it('names the right that an older token does not have', async ({ account, project }) => {
    await project.run(SETUP);
    account.rights.delete('Workers Routes Read');
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain('The API token misses a right: "Workers Routes Read"');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });

  it('stops at a bucket that somebody made public', async ({ account, project }) => {
    await project.run(SETUP);
    account.buckets.set(NAME, { files: [], isPublic: true, name: NAME });
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain(`The R2 bucket ${NAME} is public`);
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('an address on workers.dev', () => {
  it.for([
    { command: 'deploy', hasOwnAddress: true, hasPreviews: false },
    { command: 'deploy', hasOwnAddress: false, hasPreviews: true },
    { command: 'setup --yes', hasOwnAddress: false, hasPreviews: true },
  ])('goes away with %j, also without a new version', async (scene, { account, project }) => {
    const { command, ...addresses } = scene;

    await project.run(SETUP);
    Object.assign(account.scripts.get(NAME) ?? {}, addresses);
    account.writes.length = 0;

    const { code } = await project.run(command.split(' '));

    expect(code).toBe(0);
    expect(account.writes).toStrictEqual([`POST workers/scripts/${NAME}/subdomain`]);
    expect(account.scripts.get(NAME)).toMatchObject({ hasOwnAddress: false, hasPreviews: false });
  });
});

describe.concurrent('the project of the settings', () => {
  const settings = JSON.stringify({ ...JSON.parse(SETTINGS), project: 'press-kit' });

  it.for([['deploy'], ['setup', '--yes']])(
    'stops soba %s in the repository of another one',
    async (args, { account, project }) => {
      await project.run(SETUP);

      const bucket = account.buckets.get(NAME);

      if (bucket !== undefined) {
        bucket.defaultProject = 'shop';
      }

      account.writes.length = 0;
      await project.writeSettings(settings);

      const { code, output } = await project.run(args);

      expect(output).toContain('is the server of the project "shop"');
      expect(output).toContain('npx -y @reyzai/soba@latest share');
      expect(code).toBe(1);
      expect(account.writes).toStrictEqual([]);
    },
  );

  it('gets the boards that are there already', async ({ project }) => {
    const { output: firstOutput } = await project.run(SETUP);

    expect(firstOutput).toContain('soba.config.json names no `project`');

    await project.writeSettings(settings);

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain('Its boards belong to the project "press-kit"');
    expect(output).not.toContain('names no `project`');
    expect(code).toBe(0);
  });
});

describe.concurrent('a host that everybody could open', () => {
  it('stays closed', async ({ account, project }) => {
    await project.run(SETUP);
    account.applications[0]?.policies.push({ ...POLICY, include: [{ everyone: {} }] });
    account.domains.length = 0;
    account.dnsRecords.length = 0;
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain('lets strangers in');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('a server that a team made by hand', () => {
  it('keeps its names', async ({ account, project }) => {
    addServerMadeByHand(account);
    await project.writeSettings(SETTINGS);

    const { code } = await project.run(['deploy']);

    expect(code).toBe(0);
    expect(account.faults).toStrictEqual([]);
    expect([...account.scripts.keys()]).toStrictEqual(['boards']);

    expect(account.scripts.get('boards')?.bindings).toStrictEqual(
      expect.arrayContaining([
        { name: 'ACCESS_AUDIENCE', text: 'audience-of-the-team', type: 'plain_text' },
        { bucket_name: 'pages', name: 'STORIES', type: 'r2_bucket' },
      ]),
    );
  });

  it('belongs to soba deploy, and not to soba setup', async ({ account, project }) => {
    addServerMadeByHand(account);

    const { code, output } = await project.run(SETUP);

    expect(output).toContain('is a server of Soba already, in the Worker "boards"');
    expect(output).toContain('npx -y @reyzai/soba@latest deploy');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('a setting of the Worker that a team changed in the dashboard', () => {
  it('stays after a new deployment', async ({ account, project }) => {
    await project.run(SETUP);

    const script = account.scripts.get(NAME);

    if (script !== undefined) {
      script.settings = {
        cache_options: { enabled: true },
        limits: { cpu_ms: 50 },
        logpush: true,
        observability: { enabled: true, head_sampling_rate: 0.5, logs: null, traces: null },
        placement: { mode: 'smart' },
        tail_consumers: [{ service: 'log-reader' }],
      };
    }

    await project.writeSettings(SETTINGS);

    const { code } = await project.run(['deploy']);

    expect(code).toBe(0);
    expect(account.faults).toStrictEqual([]);

    expect(account.scripts.get(NAME)?.settings).toMatchObject({
      cache_options: { enabled: true },
      limits: { cpu_ms: 50 },
      logpush: true,
      observability: { enabled: true, head_sampling_rate: 0.5 },
      placement: { mode: 'smart' },
      tail_consumers: [{ service: 'log-reader' }],
    });
  });

  // The schema fits the request of Wrangler to two kinds of a placement, so this test looks at the setting alone.
  it('stays also when it names a region', async ({ account, project }) => {
    await project.run(SETUP);

    const script = account.scripts.get(NAME);

    if (script !== undefined) {
      script.settings = {
        placement: { mode: 'targeted', target: [{ region: 'aws:eu-central-1' }] },
      };
    }

    await project.writeSettings(SETTINGS);
    await project.run(['deploy']);

    expect(account.scripts.get(NAME)?.settings).toMatchObject({
      placement: { region: 'aws:eu-central-1' },
    });
  });
});
