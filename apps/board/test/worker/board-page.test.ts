import type { ClientConfig } from '@soba/config';

import { CLIENT_CONFIG, CONFIG_FILE, parseConfig } from '@soba/config';
import { expect, it } from 'vitest';

import { addConfigToPage } from '#server/config-page.ts';

import { ALICE } from './access-token.ts';
import { send } from './worker-request.ts';

const NOT_FOUND = 404;

const STORYBOOK = {
  buildTask: '@acme/shop#storybook:build',
  folder: '../shop/storybook-static',
  prefix: 'shop',
};

// What the script of the page sets, before the code of the board runs.
function readGivenConfig(page: string): ClientConfig {
  const { settings = '' } = /globalThis\.sobaConfig = (?<settings>.+);/u.exec(page)?.groups ?? {};

  return CLIENT_CONFIG.strict().parse(JSON.parse(settings));
}

it('gives the settings of the team to the board in its page', async () => {
  const response = await send(ALICE, '/');
  const config = readGivenConfig(await response.text());

  expect(config).toMatchObject({ locales: ['tr', 'en', 'de'], name: 'Shop design' });
});

it('keeps the server, the folders and the build of the team out of the browser', async () => {
  const page = await send(ALICE, '/');
  const file = await send(ALICE, `/${CONFIG_FILE}`);

  expect(readGivenConfig(await page.text())).toMatchObject({
    storybooks: [{ prefix: 'app' }, { prefix: 'admin' }],
    texts: {},
  });

  expect(file.status).toBe(NOT_FOUND);
});

it('refuses a page that has no place for the settings', () => {
  const config = parseConfig(JSON.stringify({ storybooks: [STORYBOOK] }));

  expect(() => addConfigToPage('<title>Soba</title>', config)).toThrow('<!-- soba.config.json -->');
});

it('gives the page anew to a browser that has it, so changed settings arrive', async () => {
  const { headers } = await send(ALICE, '/');

  expect(headers.get('etag')).toBeNull();
  expect(headers.get('cache-control')).toBe('no-cache');
});

it('runs no code that stands in a setting', () => {
  const name = '</script><script>alert("$&")</script>';
  const config = parseConfig(JSON.stringify({ name, storybooks: [STORYBOOK] }));
  const page = addConfigToPage('<title>Soba</title><!-- soba.config.json -->', config);

  expect(page.split('</script>')).toHaveLength(2);
  expect(readGivenConfig(page).name).toBe(name);
});
