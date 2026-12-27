// @vitest-environment node

import { mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';

import type { Catalogs } from './message-texts.ts';

import { CATALOGS } from './message-texts.ts';
import { staticDirs } from './preset.ts';

interface Messages {
  readonly [key: string]: Messages | string;
}

async function buildTexts(files: Readonly<Record<string, Messages>>): Promise<Catalogs> {
  await using repository = await mkdtempDisposable(path.join(tmpdir(), 'catalogs-'));
  const app = path.join(repository.path, 'apps/web');

  await mkdir(path.join(repository.path, '.git'));
  await mkdir(path.join(app, 'messages'), { recursive: true });

  await Promise.all(
    Object.entries(files).map(async ([locale, content]) =>
      writeFile(path.join(app, 'messages', `${locale}.json`), JSON.stringify(content)),
    ),
  );

  const [folder] = await staticDirs([], {
    catalogs: [
      {
        files: Object.fromEntries(
          Object.keys(files).map((locale) => [locale, `../messages/${locale}.json`]),
        ),
        name: 'web',
      },
    ],
    configDir: path.join(app, '.storybook'),
  });

  const content = await readFile(path.join(z.string().parse(folder), 'texts.json'), 'utf-8');

  return CATALOGS.parse(JSON.parse(content));
}

it('puts the messages of each locale into the build, from flat and from grouped files', async () => {
  const { web } = await buildTexts({
    de: { cart: { title: 'Dein Warenkorb' }, close: 'Schließen' },
    en: { cart: { title: 'Your cart' }, close: 'Close' },
  });

  expect(web?.files).toStrictEqual({
    de: 'apps/web/messages/de.json',
    en: 'apps/web/messages/en.json',
  });

  expect(web?.messages['cart.title']?.texts).toStrictEqual({
    de: [{ form: null, path: ['cart', 'title'], placeholders: [], text: 'Dein Warenkorb' }],
    en: [{ form: null, path: ['cart', 'title'], placeholders: [], text: 'Your cart' }],
  });

  expect(web?.messages['close']?.texts['en']).toMatchObject([{ path: ['close'], text: 'Close' }]);
});

it.each([
  ['one brace', 'Order {number}', ['{number}']],
  ['two braces', 'Hello {{name}}', ['{{name}}']],
  [
    'the forms of a plural',
    '{n, plural, one {# item} other {{n} items}}.',
    ['{n, plural, one {# item} other {{n} items}}'],
  ],
  [
    'tags',
    'Read the <a>terms</a> of <b>{shop}</b><br/>',
    ['<a>', '</a>', '<b>', '{shop}', '</b>', '<br/>'],
  ],
  ['a sign that is no tag', '1 < 2', []],
])('finds the placeholders of a text with %s', async (_case, text, placeholders) => {
  const { web } = await buildTexts({ en: { text } });
  const found = web?.messages['text']?.texts['en']?.[0]?.placeholders;

  expect(found?.map((placeholder) => placeholder.text)).toStrictEqual(placeholders);
});

it('leaves a Storybook without message files as it is', async () => {
  expect(await staticDirs(['../public'], { configDir: '.storybook' })).toStrictEqual(['../public']);
});
