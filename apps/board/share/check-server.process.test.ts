import { describe, expect } from 'vitest';

import { HOST, it, SETUP } from '#test/share/setup-scene.fixture.ts';

const READY = `The server is ready: https://${HOST}`;
const OLD_ADDRESS = 'This computer does not reach it yet.';
const DNS_HOST = 'cloudflare-dns.com';

describe.concurrent('the last check', () => {
  it.for([SETUP, ['deploy']])(
    'says that only this computer has an old address, with %j',
    async (args, { network, project }) => {
      await project.run(SETUP);
      network.hasOldAddresses = true;

      const { code, output } = await project.run(args);

      expect(output).toContain(READY);
      expect(output).toContain(OLD_ADDRESS);
      expect(output).toContain('up to a day');
      expect(code).toBe(0);
    },
  );

  // Each look before has a certificate of another website, so it must not count as the server.
  it('waits for the certificate, and says so', async ({ account, network, project }) => {
    network.missingCertificates = 8;

    const { code, output } = await project.run(SETUP);

    expect(network.missingCertificates).toBe(0);
    expect(output).toContain(`Cloudflare does not answer for ${HOST} yet`);
    expect(output).toContain('certificate');
    expect(output).toContain(READY);
    expect(output).not.toContain(OLD_ADDRESS);
    expect(code).toBe(0);
    expect(account.faults).toStrictEqual([]);
  });

  it('does not trust another answer that this computer gets', async ({ network, project }) => {
    network.otherWebsites = 4;

    const { code, output } = await project.run(SETUP);

    expect(network.otherWebsites).toBe(0);
    expect(output).toContain('this computer gets another answer');
    expect(output).toContain(READY);
    expect(output).not.toContain(OLD_ADDRESS);
    expect(code).toBe(0);
  });

  it('says that it cannot ask the DNS of Cloudflare', async ({ network, project }) => {
    network.serveHost(DNS_HOST, () => new Response(null, { status: 503 }));
    network.missingCertificates = 2;

    const { code, output } = await project.run(SETUP);

    expect(output).toContain('The DNS of Cloudflare gives no answer');
    expect(output).toContain(READY);
    expect(output).not.toContain(OLD_ADDRESS);
    expect(code).toBe(0);
  });

  it('asks no other DNS while this computer reaches the server', async ({ network, project }) => {
    const requests: string[] = [];

    network.serveHost(DNS_HOST, ({ url }) => {
      requests.push(url);

      return new Response(null, { status: 503 });
    });

    const { code } = await project.run(SETUP);

    expect(code).toBe(0);
    expect(requests).toStrictEqual([]);
  });
});
