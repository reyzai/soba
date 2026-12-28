import { describe, expect } from 'vitest';

import {
  ACCOUNT_ID,
  API_TOKEN,
  CloudflareAccount,
} from '#test/share/cloudflare-account.fixture.ts';
import { HOST, it, SETUP } from '#test/share/setup-scene.fixture.ts';

const OTHER_TOKEN = 'api-token-of-another-account';
const IN_TERMINAL = SETUP.filter((word) => word !== '--yes');
const LAST_WORDS = 'The API token did its work.';
const PRESS_ENTER = 'Press Enter';

const NAMESERVERS = 'ada.ns.cloudflare.com and bob.ns.cloudflare.com';
const STORAGE_LINK = `https://dash.cloudflare.com/${ACCOUNT_ID}/r2/overview`;
const SIGN_IN_LINK = 'https://one.dash.cloudflare.com';
const DOMAINS_LINK = `https://dash.cloudflare.com/${ACCOUNT_ID}/domains/overview`;
const TOKEN_LINK = 'https://dash.cloudflare.com/?to=/:account/api-tokens&';

// The start of the ID keeps it apart from the subdomain of another account.
const SUBDOMAIN = `example-com-${ACCOUNT_ID.replace(/(?<start>^.{6}).*/u, '$<start>')}`;

function countWords(output: string, words: string): number {
  return output.split(words).length - 1;
}

// Nobody did anything in it yet.
function clearAccount(account: CloudflareAccount): void {
  Object.assign(account, {
    hasR2: false,
    hasZeroTrust: false,
    workersSubdomain: undefined,
    zoneStatus: 'pending',
  });
}

describe.concurrent('soba setup in an account that misses something', () => {
  it('lists every missing part at once without a terminal, and ends', async ({
    account,
    project,
  }) => {
    clearAccount(account);

    const { code, output } = await project.run(SETUP);

    expect(output).not.toContain(API_TOKEN);
    expect(output).toContain('Missing  The domain example.com');
    expect(output).toContain(NAMESERVERS);
    expect(output).toContain('Missing  Zero Trust');
    expect(output).toContain(SIGN_IN_LINK);
    expect(output).toContain('Missing  R2');
    expect(output).toContain(STORAGE_LINK);
    expect(output).toContain('Later    The workers.dev subdomain');
    expect(countWords(output, 'Missing  R2')).toBe(1);
    expect(output).not.toContain(PRESS_ENTER);
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
    expect(account.faults).toStrictEqual([]);
  });

  it('looks again after Enter with the same token, until everything is there', async ({
    account,
    project,
  }) => {
    clearAccount(account);

    const output = await project.runInTerminal(
      IN_TERMINAL,
      [
        ['Paste the token.', API_TOKEN],
        [
          PRESS_ENTER,
          '',
          (): void => {
            account.zoneStatus = 'active';
            account.hasZeroTrust = true;
          },
        ],
        [
          PRESS_ENTER,
          '',
          (): void => {
            account.hasR2 = true;
          },
        ],
        ['Make this now?', 'y'],
      ],
      LAST_WORDS,
    );

    expect(output).toContain('Done     The domain example.com');
    expect(output).toContain(`The server is ready: https://${HOST}`);
    expect(countWords(output, 'Paste the token.')).toBe(1);
    expect(output).not.toContain(API_TOKEN);
    expect(account.faults).toStrictEqual([]);
  });

  it('ends at Ctrl+C, and changes nothing', async ({ account, project }) => {
    account.hasR2 = false;

    const output = await project.runInTerminal(
      IN_TERMINAL,
      [
        ['Paste the token.', API_TOKEN],
        [PRESS_ENTER, '\u0003'],
      ],
      PRESS_ENTER,
    );

    expect(countWords(output, PRESS_ENTER)).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('the list of missing parts', () => {
  it('asks for the plan of a domain that nobody finished', async ({ account, project }) => {
    account.zoneStatus = 'initializing';

    const { code, output } = await project.run(SETUP);

    expect(output).toContain(`https://dash.cloudflare.com/${ACCOUNT_ID}/example.com`);
    expect(output).toContain('choose the Free plan');
    expect(output).not.toContain(NAMESERVERS);
    expect(code).toBe(1);
  });

  it('names a missing right beside the other missing parts', async ({ account, project }) => {
    account.hasR2 = false;
    account.rights.delete('Access: Organizations, Identity Providers, and Groups Write');

    const { output } = await project.run(SETUP);

    expect(output).toContain('Missing  Zero Trust');
    expect(output).toContain('The API token misses a right: "Access: Organizations');
    expect(output).toContain('Missing  R2');
  });
});

describe.concurrent('the account of the token', () => {
  it('has a name when the domain is not in it, and the next token goes on', async ({
    account,
    network,
    project,
  }) => {
    network.addAccount(
      new CloudflareAccount({ name: 'Private', token: OTHER_TOKEN, zoneName: undefined }),
    );

    const output = await project.runInTerminal(
      IN_TERMINAL,
      [
        ['Paste the token.', OTHER_TOKEN],
        [PRESS_ENTER, API_TOKEN],
        ['Make this now?', 'y'],
      ],
      LAST_WORDS,
    );

    expect(output).toContain('The API token belongs to the Cloudflare account "Private".');
    expect(output).toContain(`Missing  The domain of ${HOST}`);
    expect(output).toContain(DOMAINS_LINK);
    expect(output).toContain(`https://${HOST} in the Cloudflare account "Acme" gets:`);
    expect(output).toContain(`The server is ready: https://${HOST}`);
    expect(output).not.toContain(OTHER_TOKEN);
    expect(output).not.toContain(API_TOKEN);
    expect(account.faults).toStrictEqual([]);
  });

  it('shows what else is missing when the domain is not in it', async ({ network, project }) => {
    const other = new CloudflareAccount({ token: OTHER_TOKEN, zoneName: undefined });

    clearAccount(other);
    network.addAccount(other);

    const { code, output } = await project.run(SETUP, {
      variables: { CLOUDFLARE_API_TOKEN: OTHER_TOKEN },
    });

    expect(output).toContain(`Missing  The domain of ${HOST}`);
    expect(output).toContain(TOKEN_LINK);
    expect(output).toContain('Missing  Zero Trust');
    expect(output).toContain('Missing  R2');
    expect(code).toBe(1);
    expect(other.writes).toStrictEqual([]);
    expect(other.faults).toStrictEqual([]);
  });
});

describe.concurrent('the name of the account', () => {
  it('comes from another domain when Cloudflare lists no account', async ({ network, project }) => {
    const other = new CloudflareAccount({
      name: 'Private',
      token: OTHER_TOKEN,
      zoneName: 'example.net',
    });

    other.isListed = false;
    network.addAccount(other);

    const { output } = await project.run(SETUP, {
      variables: { CLOUDFLARE_API_TOKEN: OTHER_TOKEN },
    });

    expect(output).toContain('The API token belongs to the Cloudflare account "Private".');
  });

  it('stays unknown when Cloudflare gives none', async ({ network, project }) => {
    const other = new CloudflareAccount({ token: OTHER_TOKEN, zoneName: undefined });

    other.isListed = false;
    network.addAccount(other);

    const { code, output } = await project.run(SETUP, {
      variables: { CLOUDFLARE_API_TOKEN: OTHER_TOKEN },
    });

    expect(output).toContain('Cloudflare does not say which account this API token belongs to.');
    expect(output).toContain(`Missing  The domain of ${HOST}`);
    expect(output).toContain('Later    Zero Trust, R2 and the workers.dev subdomain');
    expect(code).toBe(1);
  });

  it('asks for another token when Cloudflare does not know the first one', async ({
    account,
    project,
  }) => {
    const output = await project.runInTerminal(
      IN_TERMINAL,
      [
        ['Paste the token.', 'two words'],
        [PRESS_ENTER, 'wrong-token'],
        [PRESS_ENTER, API_TOKEN],
        ['Make this now?', 'n'],
      ],
      'Nothing is changed.',
    );

    expect(output).toContain('This is no API token of Cloudflare');
    expect(output).toContain('Cloudflare does not know this API token');
    expect(output).not.toContain('wrong-token');
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('the workers.dev subdomain', () => {
  it('stands in the plan, and comes before the Worker', async ({ account, project }) => {
    account.workersSubdomain = undefined;

    const { code, output } = await project.run(SETUP);
    const [writes, names] = [account.writes, `soba-${HOST.replaceAll('.', '-')}`];

    expect(output).toContain(`The workers.dev subdomain "${SUBDOMAIN}"`);
    expect(code).toBe(0);
    expect(account.workersSubdomain).toBe(SUBDOMAIN);

    expect(writes.indexOf('PUT workers/subdomain')).toBeLessThan(
      writes.indexOf(`PUT workers/scripts/${names}`),
    );

    expect(account.faults).toStrictEqual([]);
  });

  it('does not come before the yes', async ({ account, project }) => {
    account.workersSubdomain = undefined;

    const output = await project.runInTerminal(
      IN_TERMINAL,
      [
        ['Paste the token.', API_TOKEN],
        ['Make this now?', 'n'],
      ],
      'Nothing is changed.',
    );

    expect(output).toContain(`The workers.dev subdomain "${SUBDOMAIN}"`);
    expect(account.workersSubdomain).toBeUndefined();
    expect(account.writes).toStrictEqual([]);
  });

  it('stays the one that somebody made meanwhile', async ({ account, project }) => {
    account.workersSubdomain = undefined;

    account.onWrite(() => {
      account.workersSubdomain ??= 'made-in-the-dashboard';

      return undefined;
    });

    const { code } = await project.run(SETUP);

    expect(code).toBe(0);
    expect(account.workersSubdomain).toBe('made-in-the-dashboard');
  });
});

describe.concurrent('soba deploy in an account that misses something', () => {
  it('lists every missing part at once', async ({ account, project }) => {
    await project.run(SETUP);
    account.hasR2 = false;
    account.hasZeroTrust = false;
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain('Missing  Zero Trust');
    expect(output).toContain('Missing  R2');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });

  it('says that the workers.dev subdomain is gone', async ({ account, project }) => {
    await project.run(SETUP);
    account.workersSubdomain = undefined;
    account.writes.length = 0;

    const { code, output } = await project.run(['deploy']);

    expect(output).toContain('This Cloudflare account has no workers.dev subdomain');
    expect(code).toBe(1);
    expect(account.writes).toStrictEqual([]);
  });
});
