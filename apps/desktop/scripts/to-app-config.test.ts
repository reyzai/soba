import { parseConfig } from '@soba/config';
import { expect, it } from 'vitest';

import teamConfig from './team.conf.fixture.json' with { type: 'json' };
import { toAppConfig } from './to-app-config.ts';

const STORYBOOK = {
  buildTask: '@acme/shop#storybook:build',
  folder: '../shop/storybook-static',
  prefix: 'shop',
};

it('gives the app the file that its Rust code reads in its own test', () => {
  const access = { audience: '0123456789abcdef', teamHost: 'acme.cloudflareaccess.com' };

  const config = parseConfig(
    JSON.stringify({
      name: 'Shop design',
      server: { access, address: 'https://design.example.com' },
      storybooks: [STORYBOOK],
      viewports: [{ height: 844, label: 'Phone', value: 'phone', width: 390 }],
    }),
  );

  expect(toAppConfig(config)).toStrictEqual(teamConfig);
});

it('gives the app this Mac alone without a server', () => {
  const config = parseConfig(JSON.stringify({ storybooks: [STORYBOOK] }));

  expect(toAppConfig(config).plugins.boards.servers).toStrictEqual([
    { address: 'http://localhost:6013', name: 'This Mac', startCommand: 'bun run start' },
  ]);
});
