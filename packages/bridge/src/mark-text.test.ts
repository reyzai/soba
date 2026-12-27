import type { PostProcessorModule } from 'i18next';

import { init, t as translate, use } from 'i18next';
import { afterEach, expect, it } from 'vitest';
import { z } from 'zod';

import type { MessageEdit } from './marks.ts';

import { markText } from './mark-text.ts';
import { MarkedTexts } from './marked-texts.ts';

const RESOURCES = {
  greeting: 'Hello {{name}}',
  items_one: '{{count}} item',
  items_other: '{{count}} items',
};

const texts = new MarkedTexts();

afterEach(() => {
  texts.stop();
  texts.showEdits([]);
  document.body.replaceChildren();
});

const RESOLVED = z.object({ exactUsedKey: z.string() });

const MARK_TEXTS: PostProcessorModule = {
  name: 'soba',
  // A plural has one key for each form, and only this option names the one that i18next took.
  process: (text, _key, { i18nResolved }) =>
    markText(text, { catalog: 'web', key: RESOLVED.parse(i18nResolved).exactUsedKey }),
  type: 'postProcessor',
};

it('marks the texts of i18next, each form of a plural as a message of its own', async () => {
  use(MARK_TEXTS);

  await init({
    lng: 'en',
    postProcess: 'soba',
    postProcessPassResolved: true,
    resources: { en: { translation: RESOURCES } },
  });

  const edits: MessageEdit[] = [
    {
      catalog: 'web',
      key: 'items_other',
      texts: [
        {
          from: RESOURCES.items_other,
          placeholders: [{ isTag: false, text: '{{count}}' }],
          to: '{{count}} things',
        },
      ],
    },
  ];

  document.body.innerHTML = [
    `<p>${translate('greeting', { name: 'Ada' })}</p>`,
    `<p>${translate('items', { count: 1 })}</p>`,
    `<p>${translate('items', { count: 2 })}</p>`,
  ].join('');

  texts.watch(document);
  texts.showEdits(edits);

  expect(document.body.textContent).toBe('Hello Ada1 item2 things');

  expect(
    [...document.querySelectorAll('p')].flatMap((line) => texts.findMessages(line)),
  ).toMatchObject([{ key: 'greeting' }, { key: 'items_one' }, { key: 'items_other' }]);
});
