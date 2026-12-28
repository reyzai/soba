import { expect, it } from 'vitest';

import packageJson from '#package.json' with { type: 'json' };

import { ALICE } from './access-token.ts';
import { send } from './worker-request.ts';

it('tells the name that the team gave to the server, its version and its default project', async () => {
  const response = await send(ALICE, '/api/server');

  expect(await response.json()).toStrictEqual({
    defaultProject: 'shop',
    name: 'Acme',
    version: packageJson.version,
  });
});
