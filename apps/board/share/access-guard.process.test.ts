import { describe, expect } from 'vitest';

import type { CloudflareAccount } from '#test/share/cloudflare-account.fixture.ts';
import type { TeamProject } from '#test/share/team-project.fixture.ts';

import { HOST, it, NAME, PAGES_HOST, SETUP, TITLE } from '#test/share/setup-scene.fixture.ts';

const GUESTS = 'b8a1c0de-0000-4000-8000-000000000003';
const POLICY = { id: 'b8a1c0de-0000-4000-8000-000000000001', name: 'Other' };
const TEAM_RULE = { email_domain: { domain: 'example.com' } };
const STRANGER_RULE = { everyone: {} };

const LATER_RUNS = [['setup', '--yes'], ['deploy']] as const;

// What somebody could change by hand, with the word that the command names.
const OPEN_POLICIES = [
  { decision: 'allow', include: [{ email_domain: { domain: 'gmail.com' } }], word: 'gmail.com' },
  { decision: 'allow', include: [TEAM_RULE, STRANGER_RULE], word: 'everyone' },
  { decision: 'non_identity', include: [{ any_valid_service_token: {} }], word: 'any_valid' },
  { decision: 'allow', include: [{ geo: { country_code: 'DE' } }], word: 'country_code' },
  { decision: 'allow', include: [{ ip: { ip: '0.0.0.0/1' } }], word: '0.0.0.0/1' },
  { decision: 'allow', include: [{ ip: { ip: '::/0' } }], word: '::/0' },
  { decision: 'allow', include: [{ login_method: { id: GUESTS } }], word: 'login_method' },
  { decision: 'allow', include: [{ group: { id: GUESTS } }], word: GUESTS },
  { decision: 'bypass', include: [{ ip: { ip: '192.0.2.1/32' } }], word: 'Bypass' },
  {
    decision: 'allow',
    include: [STRANGER_RULE],
    require: [{ geo: { country_code: 'DE' } }],
    word: 'everyone',
  },
];

const CLOSED_POLICIES = [
  { decision: 'allow', include: [STRANGER_RULE], require: [TEAM_RULE], title: 'a required domain' },
  { decision: 'deny', include: [STRANGER_RULE], title: 'the action Block' },
  { decision: 'allow', include: [{ ip: { ip: '192.0.2.0/24' } }], title: 'a small network' },
];

interface Scene {
  readonly account: CloudflareAccount;
  readonly project: TeamProject;
}

// Makes the server, and forgets the changes of that run.
async function setUp({ account, project }: Scene): Promise<void> {
  await project.run(SETUP);
  account.writes.length = 0;
}

async function expectRefusal(
  { account, project }: Scene,
  args: readonly string[],
  words: string,
): Promise<void> {
  const { code, output } = await project.run(args);

  expect(output).toContain(words);
  expect(code).toBe(1);
  expect(account.writes).toStrictEqual([]);
  expect(account.faults).toStrictEqual([]);
}

describe.concurrent('a policy that lets a stranger in', () => {
  for (const args of LATER_RUNS) {
    it.for(OPEN_POLICIES)(
      `stops soba ${args[0]} at $word`,
      async ({ word, ...rules }, { account, project }) => {
        account.groups.push({ id: GUESTS, include: [STRANGER_RULE], name: 'Guests' });
        await setUp({ account, project });
        account.applications[0]?.policies.push({ ...POLICY, ...rules });

        await expectRefusal({ account, project }, args, 'The policy "Other"');
        await expectRefusal({ account, project }, args, 'lets strangers in');
        await expectRefusal({ account, project }, args, word);
      },
    );
  }

  it('stops at a public mail domain in the policy of Soba', async ({ account, project }) => {
    await setUp({ account, project });
    account.applications[0]?.policies[0]?.include.push({ email_domain: { domain: 'hey.com' } });

    await expectRefusal({ account, project }, ['deploy'], 'hey.com');
  });

  it('stops before the application gets such a policy', async ({ account, project }) => {
    account.policies.push({
      ...POLICY,
      decision: 'allow',
      include: [{ email_domain: { domain: 'gmail.com' } }],
      name: TITLE,
    });

    const args = ['setup', '--server', `https://${HOST}`, '--yes'];

    await expectRefusal({ account, project }, args, 'Everybody can get an address at gmail.com');
  });

  it.for(CLOSED_POLICIES)(
    'goes on with $title',
    async ({ title, ...rules }, { account, project }) => {
      await setUp({ account, project });
      account.applications[0]?.policies.push({ ...POLICY, ...rules, name: title });

      const { code } = await project.run(['deploy']);

      expect(code).toBe(0);
    },
  );
});

describe.concurrent('a part of a host without a sign-in', () => {
  it('stops soba deploy at an application for a path', async ({ account, project }) => {
    await setUp({ account, project });

    account.foreignApplications.push({
      aud: 'hooks',
      domain: `${HOST}/hooks`,
      id: GUESTS,
      name: 'Hooks',
      policies: [{ ...POLICY, decision: 'bypass', include: [STRANGER_RULE] }],
      type: 'self_hosted',
    });

    await expectRefusal({ account, project }, ['deploy'], 'application "Hooks" lets strangers in');
  });

  it.for(LATER_RUNS)('stops soba %s at a public path', async (args, { account, project }) => {
    await setUp({ account, project });

    account.applications = account.applications.map((application) => ({
      ...application,
      destinations: application.destinations.map((destination) => ({
        ...destination,
        overrides: [{ behavior: 'public', path_pattern: '/api/*' }],
      })),
    }));

    await expectRefusal({ account, project }, args, '/api/*');
  });
});

describe.concurrent('the new login method', () => {
  const wiki = {
    aud: 'wiki',
    destinations: [{ type: 'public', uri: 'wiki.example.com' }],
    domain: 'wiki.example.com',
    id: GUESTS,
    name: 'Wiki',
    policies: [{ ...POLICY, decision: 'allow', include: [STRANGER_RULE], name: 'Everyone' }],
    type: 'self_hosted',
  };

  it.for([{ allowed_idps: null }, { allowed_idps: [] }, {}])(
    'opens no other application, with %j',
    async (fields, { account, project }) => {
      account.foreignApplications.push({ ...wiki, ...fields });

      await expectRefusal(
        { account, project },
        SETUP,
        'The Access application "Wiki" takes every login method',
      );
    },
  );

  it('is for the whole account, and the plan says so', async ({ account, project }) => {
    account.foreignApplications.push({ ...wiki, allowed_idps: [GUESTS] });

    const { code, output } = await project.run(SETUP);

    expect(output).toContain('One-time PIN for the whole account');
    expect(code).toBe(0);
  });
});

describe.concurrent('an application that somebody changed by hand', () => {
  it('gets its name back, and is not deleted', async ({ account, project }) => {
    await setUp({ account, project });

    account.applications = account.applications.map((application) => ({
      ...application,
      name: 'Boards',
    }));

    await expectRefusal(
      { account, project },
      ['setup', '--yes'],
      `Do not delete it, because that takes the sign-in away from ${HOST}`,
    );

    await expectRefusal({ account, project }, ['setup', '--yes'], `the name "${TITLE}"`);
  });

  it('keeps its settings in an update, without the empty fields', async ({ account, project }) => {
    await setUp({ account, project });

    account.applications = account.applications.map((application) => ({
      ...application,
      allowed_idps: null,
      custom_deny_url: null,
      http_only_cookie_attribute: false,
      session_duration: '8h',
    }));

    const { code } = await project.run(['setup', '--yes']);

    expect(code).toBe(0);
    expect(account.faults).toStrictEqual([]);
    expect(account.applications[0]).toMatchObject({ session_duration: '8h' });
    expect(account.applications[0]).not.toHaveProperty('allowed_idps');
    expect(account.applications[0]).not.toHaveProperty('custom_deny_url');
    expect(account.applications[0]?.destinations[0]).not.toHaveProperty('overrides');
  });
});

describe.concurrent('an answer with an empty field', () => {
  it('stops nothing', async ({ account, project }) => {
    account.foreignApplications.push({
      allowed_idps: null,
      aud: null,
      destinations: null,
      domain: null,
      id: GUESTS,
      name: null,
      policies: null,
      same_site_cookie_attribute: null,
      self_hosted_domains: null,
      type: 'app_launcher',
    });

    account.groups.push({ exclude: null, id: GUESTS, include: null, name: null, require: null });

    const { code } = await project.run(SETUP);

    expect(code).toBe(0);
    expect(account.domains.map(({ hostname }) => hostname)).toStrictEqual([PAGES_HOST, HOST]);
    expect(account.scripts.has(NAME)).toBe(true);
  });
});
