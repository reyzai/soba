import { describe, expect } from 'vitest';

import type { CloudflareAccount } from '#test/share/cloudflare-account.fixture.ts';
import type { TeamProject } from '#test/share/team-project.fixture.ts';

import { API_TOKEN } from '#test/share/cloudflare-account.fixture.ts';
import { HOST, it, NAME, PAGES_HOST, SETUP, TITLE } from '#test/share/setup-scene.fixture.ts';

const UPLOAD = `POST workers/scripts/${NAME}/assets-upload-session`;

// Each request that a full run changes something with, in order. An ID stands as `<id>`.
const WRITES = [
  'POST access/identity_providers',
  'POST access/policies',
  'POST access/apps',
  'POST r2/buckets',
  UPLOAD,
  'POST workers/assets/upload',
  `PUT workers/scripts/${NAME}`,
  `POST workers/scripts/${NAME}/subdomain`,
  `PUT workers/domains`,
  `PUT workers/domains`,
  'POST access/service_tokens',
  'POST access/policies',
  'PUT access/apps/<id>',
];

const STOPS = WRITES.map((write, index) => ({ count: index + 1, write }));

const ID = /[\da-f]{8}-[\da-f-]+/u;

const POLICY = { decision: 'allow', id: 'b8a1c0de-0000-4000-8000-000000000001', name: 'Other' };

interface SetupScene {
  readonly account: CloudflareAccount;
  readonly project: TeamProject;
}

function toWrites({ writes }: CloudflareAccount): string[] {
  return writes.map((write) => write.replace(ID, '<id>'));
}

// Everything is there once, and nobody could ever open a host without a sign-in.
async function expectServer({ account, project }: SetupScene): Promise<void> {
  const [application] = account.applications;
  const [serviceToken] = account.serviceTokens;

  expect(account.faults).toStrictEqual([]);
  expect(account.openHosts).toStrictEqual([]);
  expect(account.loginMethods).toStrictEqual(['cloudflare', 'onetimepin']);
  expect(account.applications).toHaveLength(1);

  expect(application).toMatchObject({
    destinations: [{ uri: HOST }, { uri: PAGES_HOST }],
    http_only_cookie_attribute: true,
    name: TITLE,
    policies: [
      { decision: 'allow', include: [{ email_domain: { domain: 'example.com' } }] },
      { decision: 'non_identity', include: [{ service_token: { token_id: serviceToken?.id } }] },
    ],
    same_site_cookie_attribute: 'lax',
    type: 'self_hosted',
  });

  expect(account.policies).toHaveLength(2);
  expect([...account.buckets.keys()]).toStrictEqual([NAME]);
  expect([...account.scripts.keys()]).toStrictEqual([NAME]);
  expect(account.scripts.get(NAME)?.hasOwnAddress).toBe(false);

  expect(account.domains).toMatchObject([
    { hostname: PAGES_HOST, service: NAME },
    { hostname: HOST, service: NAME },
  ]);

  expect(account.serviceTokens).toHaveLength(1);

  await expect(project.readGitHubSecret('CF_ACCESS_CLIENT_ID')).resolves.toBe(
    serviceToken?.clientId,
  );

  await expect(project.readGitHubSecret('CF_ACCESS_CLIENT_SECRET')).resolves.toBe(
    serviceToken?.secret,
  );

  await expect(project.readSettings()).resolves.toContain(`"address": "https://${HOST}"`);
}

// The command changed nothing, and says why.
async function expectRefusal(
  { account, project }: SetupScene,
  words: string,
  args = SETUP,
): Promise<void> {
  const { code, output } = await project.run(args);

  expect(output).toContain(words);
  expect(output).not.toContain(API_TOKEN);
  expect(code).toBe(1);
  expect(account.writes).toStrictEqual([]);
  expect(account.faults).toStrictEqual([]);
}

describe.concurrent('a full run', () => {
  it('makes the server, and guards each host before it exists', async ({ account, project }) => {
    const { code, output } = await project.run(SETUP);

    expect(output).toContain(`The server is ready: https://${HOST}`);
    expect(output).not.toContain(API_TOKEN);
    expect(output).not.toContain(account.serviceTokens[0]?.secret);
    expect(code).toBe(0);
    expect(toWrites(account)).toStrictEqual(WRITES);
    await expectServer({ account, project });
  });

  it('gives the Worker the values of the account', async ({ account, project }) => {
    await project.run(SETUP);

    expect(account.scripts.get(NAME)?.bindings).toStrictEqual(
      expect.arrayContaining([
        { name: 'ACCESS_AUDIENCE', text: account.applications[0]?.aud, type: 'plain_text' },
        {
          name: 'ACCESS_TEAM_DOMAIN',
          text: `https://${account.teamDomain}`,
          type: 'plain_text',
        },
        { name: 'BASELINE_BOARD', text: 'branch:main', type: 'plain_text' },
        { name: 'BOARD_ORIGIN', text: `https://${HOST}`, type: 'plain_text' },
        { bucket_name: NAME, name: 'STORIES', type: 'r2_bucket' },
        { class_name: 'Board', name: 'BOARDS', type: 'durable_object_namespace' },
      ]),
    );
  });

  it('leaves the layout of the settings as it is', async ({ project }) => {
    await project.run(SETUP);

    await expect(project.readSettings()).resolves.toBe(
      `{\n  "storybooks": [{ "prefix": "web",   "app": "." }],\n  "server": { "address": "https://${HOST}" }\n}\n`,
    );
  });

  it('changes nothing when it runs again', async ({ account, project }) => {
    await project.run(SETUP);
    account.writes.length = 0;

    const { code, output } = await project.run(['setup']);

    expect(output).toContain(`Nothing to change at https://${HOST}.`);
    expect(code).toBe(0);
    expect(account.writes).toStrictEqual([]);
    await expectServer({ account, project });
  });
});

describe.concurrent('a run that stops', () => {
  it.for(STOPS)(
    'goes on after a stop at change $count, $write',
    async ({ count }, { account, project }) => {
      const { output } = await project.run(SETUP, {
        onStart: (kill) => {
          account.onWrite((_write, written) => {
            if (written === count) {
              kill();
            }
          });
        },
      });

      expect(output).not.toContain('The server is ready');
      expect(account.writes).toHaveLength(count);
      expect(account.openHosts).toStrictEqual([]);

      const { code } = await project.run(SETUP);

      expect(code).toBe(0);
      await expectServer({ account, project });
    },
  );

  it.for(STOPS)(
    'makes nothing twice when the answer to change $count is lost',
    async ({ count }, { account, project }) => {
      account.onWrite((_write, written) => {
        if (written === count) {
          account.dropAnswer();
        }
      });

      const { code } = await project.run(SETUP);

      // Wrangler has its own way with a lost connection. The rest goes on in the same run.
      if (code !== 0) {
        expect(account.writes[count - 1]).toContain('/scripts/');
        await project.run(SETUP);
      }

      await expectServer({ account, project });
    },
  );

  it('waits when Cloudflare takes no more requests', async ({ account, project }) => {
    account.refuseRequests(2);

    const { code, output } = await project.run(SETUP);

    expect(output).toContain('Cloudflare takes no more requests of this account');
    expect(output).toContain('Trying again.');
    expect(code).toBe(0);
    await expectServer({ account, project });
  });
});

describe.concurrent('an object of somebody else', () => {
  it('keeps an Access application for one of the hosts', async ({ account, project }) => {
    account.applications.push({
      aud: 'other',
      destinations: [{ uri: `${HOST}/public` }],
      id: 'b8a1c0de-0000-4000-8000-000000000002',
      name: 'Website',
      policies: [],
    });

    await expectRefusal({ account, project }, 'The Access application "Website" is there already');
  });

  it('keeps an Access application with the same name', async ({ account, project }) => {
    account.applications.push({
      aud: 'other',
      destinations: [{ uri: 'intranet.example.com' }],
      id: 'b8a1c0de-0000-4000-8000-000000000002',
      name: TITLE,
      policies: [],
    });

    await expectRefusal({ account, project }, `The Access application "${TITLE}" is there already`);
  });

  it('keeps an Access policy with the same name', async ({ account, project }) => {
    account.policies.push({ ...POLICY, include: [{ group: { id: 'other' } }], name: TITLE });
    await expectRefusal({ account, project }, `The Access policy "${TITLE}" has other rules`);
  });

  it('keeps a bucket with files', async ({ account, project }) => {
    account.buckets.set(NAME, { files: ['photo.jpg'], isPublic: false, name: NAME });
    await expectRefusal({ account, project }, `The R2 bucket ${NAME} is there already`);
  });

  it('keeps a public bucket', async ({ account, project }) => {
    account.buckets.set(NAME, { files: [], isPublic: true, name: NAME });
    await expectRefusal({ account, project }, `The R2 bucket ${NAME} is public`);
  });

  it('keeps a Worker with the same name', async ({ account, project }) => {
    account.scripts.set(NAME, { annotations: {}, bindings: [], hasOwnAddress: true });
    await expectRefusal({ account, project }, `The Worker "${NAME}" is there already`);
  });

  it('keeps a host of another Worker', async ({ account, project }) => {
    account.scripts.set('website', { annotations: {}, bindings: [], hasOwnAddress: false });
    account.attachHost(PAGES_HOST, 'website');
    await expectRefusal({ account, project }, `${PAGES_HOST} belongs to the Worker "website"`);
  });

  it('keeps a host with a DNS record', async ({ account, project }) => {
    account.dnsRecords.push({ name: HOST, type: 'CNAME' });
    await expectRefusal({ account, project }, `${HOST} is in use`);
  });

  it('keeps the secrets of the repository on GitHub', async ({ account, project }) => {
    await project.addGitHubSecret('CF_ACCESS_CLIENT_ID');

    await expectRefusal(
      { account, project },
      'acme/shop on GitHub has a secret CF_ACCESS_CLIENT_ID already',
    );
  });
});

describe.concurrent('the account', () => {
  it.for([
    'Access: Apps and Policies Write',
    'Access: Organizations, Identity Providers, and Groups Write',
    'Access: Service Tokens Write',
    'DNS Read',
    'Workers R2 Storage Write',
    'Workers Scripts Write',
    'Zone Read',
  ])('names the missing right "%s" before a change', async (right, { account, project }) => {
    account.rights.delete(right);
    await expectRefusal({ account, project }, right.replace(/ (?:Read|Write)$/u, ''));
  });

  it('names the right of a change that the token cannot make', async ({ account, project }) => {
    account.rights.delete('Access: Apps and Policies Write');
    account.rights.add('Access: Apps and Policies Read');

    const { code, output } = await project.run(SETUP);

    expect(output).toContain('The API token misses a right: "Access: Apps and Policies Write"');
    expect(code).toBe(1);
    expect(account.domains).toStrictEqual([]);
  });

  it('says that the domain is not at Cloudflare', async ({ account, project }) => {
    const args = ['setup', '--server', 'https://design.example.org', '--allow', 'example.com'];

    await expectRefusal({ account, project }, 'no zone for design.example.org', args);
  });

  it('says that the zone is not active', async ({ account, project }) => {
    account.zoneStatus = 'pending';
    await expectRefusal({ account, project }, 'The zone example.com is not active yet');
  });

  it('says that Zero Trust is not on', async ({ account, project }) => {
    account.hasZeroTrust = false;
    await expectRefusal({ account, project }, 'has no Zero Trust organization');
  });

  it('says that R2 is not on', async ({ account, project }) => {
    account.hasR2 = false;
    await expectRefusal({ account, project }, 'R2 is not on');
  });
});

describe.concurrent('the token', () => {
  it('says that Cloudflare does not know it', async ({ account, project }) => {
    const { code, output } = await project.run(SETUP, {
      variables: { CLOUDFLARE_API_TOKEN: 'another-token' },
    });

    expect(output).toContain('Cloudflare does not know this API token');
    expect(output).not.toContain('another-token');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });

  it('never quotes one with a line break', async ({ project }) => {
    const { code, output } = await project.run(SETUP, {
      variables: { CLOUDFLARE_API_TOKEN: 'first-part\nsecond-part' },
    });

    expect(output).toContain('This is no API token of Cloudflare');
    expect(output).not.toContain('part');
    expect(code).toBe(1);
  });

  it('shows the link for a new one, and asks nothing without a terminal', async ({ project }) => {
    const { code, output } = await project.run(SETUP, {
      variables: { CLOUDFLARE_API_TOKEN: undefined },
    });

    expect(output).toContain(
      'Give an API token of Cloudflare in the variable CLOUDFLARE_API_TOKEN',
    );

    expect(output).toContain('https://dash.cloudflare.com/?to=/:account/api-tokens&');
    expect(code).toBe(1);
  });
});

describe.concurrent('the people', () => {
  it('refuses a mail domain where everybody gets an address', async ({ account, project }) => {
    const args = ['setup', '--server', `https://${HOST}`, '--allow', 'gmail.com', '--yes'];

    await expectRefusal({ account, project }, 'Everybody can get an address at gmail.com', args);
  });

  it('lets in single addresses of such a domain', async ({ account, project }) => {
    const people = ['--allow', 'alice@gmail.com', '--allow', '@example.com'];

    await project.run(['setup', '--server', `https://${HOST}`, ...people, '--yes']);

    expect(account.applications[0]?.policies[0]?.include).toStrictEqual([
      { email_domain: { domain: 'example.com' } },
      { email: { email: 'alice@gmail.com' } },
    ]);
  });

  it('asks for them when nobody is named', async ({ account, project }) => {
    const args = ['setup', '--server', `https://${HOST}`, '--yes'];

    await expectRefusal({ account, project }, 'Say who may sign in', args);
  });

  it('changes only the list in a later run', async ({ account, project }) => {
    await project.run(SETUP);
    account.writes.length = 0;

    const { output } = await project.run(['setup', '--allow', 'bob@example.org', '--yes']);

    expect(output).toContain('Until now: everybody with an address @example.com.');
    expect(toWrites(account)).toStrictEqual(['PUT access/policies/<id>']);

    expect(account.applications[0]?.policies[0]?.include).toStrictEqual([
      { email: { email: 'bob@example.org' } },
    ]);
  });

  it('refuses a policy that somebody opened for everybody', async ({ account, project }) => {
    await project.run(SETUP);
    account.applications[0]?.policies.push({ ...POLICY, include: [{ everyone: {} }] });
    account.writes.length = 0;

    const { code, output } = await project.run(['setup', '--yes']);

    expect(output).toContain('The policy "Other"');
    expect(output).toContain('lets everybody in');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('the answer of a person', () => {
  it('shows the plan and changes nothing without a yes', async ({ account, project }) => {
    const args = SETUP.filter((word) => word !== '--yes');

    await expectRefusal({ account, project }, 'Nothing is changed yet', args);

    await expect(project.readSettings()).resolves.not.toContain(HOST);
  });

  it('asks for each value, and hides the token', async ({ account, project }) => {
    const output = await project.runInTerminal(
      ['setup', '--print-secret'],
      new Map([
        ['Which address does the server get?', HOST],
        ['Paste the token.', API_TOKEN],
        ['Who may sign in?', 'example.com'],
        ['Make this now?', 'y'],
      ]),
      'The API token did its work.',
    );

    expect(output).toContain(`The server is ready: https://${HOST}`);
    expect(output).not.toContain(API_TOKEN);
    expect(output).toContain(`CF_ACCESS_CLIENT_SECRET=${account.serviceTokens[0]?.secret}`);
    expect(account.domains).toHaveLength(2);
  });

  it('changes nothing after a no', async ({ account, project }) => {
    const output = await project.runInTerminal(
      SETUP.filter((word) => word !== '--yes'),
      new Map([
        ['Paste the token.', API_TOKEN],
        ['Make this now?', 'n'],
      ]),
      'Nothing is changed.',
    );

    expect(output).toContain('Nothing is changed.');
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('the service token', () => {
  it('stays away when nobody can read its secret', async ({ account, project }) => {
    await project.signOutOfGitHub();

    const { code, output } = await project.run(SETUP);

    expect(output).toContain('CI gets no service token now');
    expect(code).toBe(0);
    expect(account.serviceTokens).toStrictEqual([]);
  });

  it('shows its secret once on request', async ({ account, project }) => {
    await project.signOutOfGitHub();

    const { output } = await project.run([...SETUP, '--print-secret']);

    expect(output).toContain(`CF_ACCESS_CLIENT_SECRET=${account.serviceTokens[0]?.secret}`);
  });
});

describe.concurrent('a setting that somebody changed by hand', () => {
  it('corrects the cookies, and keeps the rest of the application', async ({
    account,
    project,
  }) => {
    await project.run(SETUP);

    account.applications = account.applications.map((application) => ({
      ...application,
      http_only_cookie_attribute: false,
      session_duration: '8h',
    }));

    account.writes.length = 0;
    await project.run(['setup', '--yes']);

    expect(toWrites(account)).toStrictEqual(['PUT access/apps/<id>']);

    expect(account.applications[0]).toMatchObject({
      http_only_cookie_attribute: true,
      policies: [{ decision: 'allow' }, { decision: 'non_identity' }],
      session_duration: '8h',
    });
  });
});
