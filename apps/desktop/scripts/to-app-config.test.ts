import { parseConfig } from '@soba/config';
import { expect, it } from 'vitest';

import teamConfig from './team.conf.fixture.json' with { type: 'json' };
import { toAppConfig } from './to-app-config.ts';

it('gives the app the file that its Rust code reads in its own test', () => {
  const config = parseConfig(
    JSON.stringify({
      commands: { start: 'bun run start' },
      server: {
        access: { audience: '0123456789abcdef', teamHost: 'acme.cloudflareaccess.com' },
        address: 'https://design.example.com',
      },
      storybooks: [{ app: '../shop', prefix: 'shop' }],
      viewports: [{ height: 844, label: 'Phone', value: 'phone', width: 390 }],
    }),
  );

  expect(toAppConfig(config)).toStrictEqual(teamConfig);
});
