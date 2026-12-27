import type { ClientConfig } from '@soba/config';

import { CLIENT_CONFIG, CONFIG_FILE, parseConfig } from '@soba/config';
import { describe, expect, it } from 'vitest';

import { addConfigToPage } from '#server/config-page.ts';

import { ALICE, CI } from './access-token.ts';
import { publishToProject, toProject } from './project-request.ts';
import { requireOk, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const NOT_FOUND = 404;

const STORYBOOK = {
  app: '../shop',
  build: ['acme', 'build-stories'],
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

const PRESS = {
  locales: ['fr', 'es'],
  name: 'Press kit',
  storybooks: [{ prefix: 'press' }],
  viewports: [{ height: 900, label: 'Poster', value: 'poster', width: 700 }],
};

async function publishSettings(project: string, settings: string): Promise<string> {
  const files = { [CONFIG_FILE]: settings, 'press/iframe.html': 'page' };

  await requireOk(await publishToProject({ files, project: toProject(project) }));

  return `${project}:branch:main`;
}

async function readBoardConfig(board: string): Promise<ClientConfig> {
  const response = await send(ALICE, `/?board=${encodeURIComponent(board)}`);

  return readGivenConfig(await response.text());
}

describe('The settings of a version', () => {
  it('give a project its own languages, sizes and name', async () => {
    const config = await readBoardConfig(await publishSettings('press', JSON.stringify(PRESS)));

    expect(config).toMatchObject(PRESS);
  });

  it('hold for the default project too, whose board opens without an address', async () => {
    await uploadVersion(CI, 'branch:main', { [CONFIG_FILE]: JSON.stringify(PRESS) });

    const response = await send(ALICE, '/');

    expect(readGivenConfig(await response.text())).toMatchObject({ locales: ['fr', 'es'] });
  });

  it.each([
    ['no-json', '{ "name": '],
    ['no-settings', '[]'],
    ['wrong-locale', JSON.stringify({ ...PRESS, locales: ['"><script>'] })],
    ['wrong-size', JSON.stringify({ ...PRESS, viewports: [] })],
    [
      'huge',
      JSON.stringify({ ...PRESS, properNames: Array.from({ length: 20_000 }).fill('Soba') }),
    ],
  ])('never break the page: %s', async (project, settings) => {
    const config = await readBoardConfig(await publishSettings(project, settings));

    expect(config).toMatchObject({ locales: ['tr', 'en', 'de'], name: 'Shop design' });
  });

  it.each(['old:branch:main', 'live:nobody'])(
    'are the ones of the server for a board without a version: %s',
    async (board) => {
      expect(await readBoardConfig(board)).toMatchObject({ locales: ['tr', 'en', 'de'] });
    },
  );

  it('take no sign into the name that turns or hides a text', async () => {
    const settings = JSON.stringify({ ...PRESS, name: '\u202EPress\u200B kit' });
    const { name } = await readBoardConfig(await publishSettings('turned', settings));

    expect(name).toBe('Press kit');
  });
});
