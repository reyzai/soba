import { expect, it } from 'vitest';

import { toLanguage } from './languages.ts';

it.each([
  ['tr', { label: 'TR', name: 'Türkçe' }],
  ['en', { label: 'EN', name: 'English' }],
  ['de', { label: 'DE', name: 'Deutsch' }],
  ['fr', { label: 'FR', name: 'Français' }],
])('names the language %s as its speakers do', (locale, language) => {
  expect(toLanguage(locale)).toStrictEqual({ ...language, value: locale });
});
