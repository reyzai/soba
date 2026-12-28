import { expect, it } from 'vitest';

import packageJson from '#package.json' with { type: 'json' };

import { ALICE } from './access-token.ts';
import { send } from './worker-request.ts';

it('tells its name, its version, its default project and the oldest app that can use it', async () => {
  const response = await send(ALICE, '/api/server');

  expect(await response.json()).toStrictEqual({
    defaultProject: 'shop',
    hasTextSocket: true,
    lowestAppVersion: '0.1.0',
    name: 'Acme',
    version: packageJson.version,
  });
});
