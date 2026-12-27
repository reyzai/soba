// @vitest-environment node

import { expect, it } from 'vitest';

import {
  CATALOGS,
  hasSamePlaceholders,
  readValues,
  replaceText,
  splitText,
} from './message-texts.ts';

const COUNT = { isTag: false, text: '{count}' };
const NAME = { isTag: false, text: '{name}' };
const LINK_START = { isTag: true, text: '{#link}' };
const LINK_END = { isTag: true, text: '{/link}' };

const RESERVED = ['{', '}', '\\'];
const LONG_TEXT_LENGTH = 10_000;
const VARIABLE_COUNT = 20;

it('splits a text into the words and the placeholders', () => {
  expect(splitText('Remove {name}?', [NAME])).toStrictEqual([
    { placeholder: null, text: 'Remove ' },
    { placeholder: NAME, text: '{name}' },
    { placeholder: null, text: '?' },
  ]);
});

it.each([
  ['the same placeholders in another order', '{count} for {name}', true],
  ['a lost placeholder', 'For {name}', false],
  ['a placeholder twice', '{name}, {name}: {count}', false],
  ['a placeholder of a person', '{name}: {count} of {total}', false],
  ['an open bracket', '{name}: {count} {', false],
])('checks a new text with %s', (_case, text, isKept) => {
  expect(hasSamePlaceholders(text, { placeholders: [NAME, COUNT] }, RESERVED)).toBe(isKept);
});

it('keeps the order of the tags, and lets the words around them move', () => {
  const original = { placeholders: [LINK_START, LINK_END] };

  expect(hasSamePlaceholders('{#link}Terms{/link} apply', original, RESERVED)).toBe(true);
  expect(hasSamePlaceholders('{/link}Terms{#link} apply', original, RESERVED)).toBe(false);
});

it('takes the values of a shown text into the new text', () => {
  const edit = { from: '{count} invites to {name}', placeholders: [COUNT, NAME] };

  expect(
    replaceText(['1.204 invites to Acme (Ar-Ge)'], { ...edit, to: '{name}: {count}' }),
  ).toStrictEqual(['Acme (Ar-Ge): 1.204']);
});

it('takes a value over a tag into another segment', () => {
  const edit = {
    from: '{name} accepts the {#link}terms{/link}',
    placeholders: [NAME, LINK_START, LINK_END],
  };

  expect(
    replaceText(['Ada accepts the ', 'terms', ''], {
      ...edit,
      to: '{#link}Terms{/link} of {name}',
    }),
  ).toStrictEqual(['', 'Terms', ' of Ada']);
});

it('changes no text that is not the original one', () => {
  expect(
    replaceText(['Remove Ada?'], {
      from: 'Invite {name}?',
      placeholders: [NAME],
      to: 'Add {name}?',
    }),
  ).toBeUndefined();
});

it('tells which form of a message a page shows', () => {
  const placeholders = [COUNT];

  expect(readValues(['1 invite'], { placeholders, text: '{count} invites' })).toBeUndefined();
  expect(readValues(['1 invite'], { placeholders, text: '{count} invite' })).toBeDefined();
});

it.each([
  { shown: '3 of 4 of 5', text: '{count} of {name}', values: ['3', '4 of 5'] },
  { shown: 'Ada', text: '{count}{name}', values: ['', 'Ada'] },
  { shown: 'a', text: 'a{count}a', values: undefined },
  { shown: 'Cancel ', text: 'Cancel', values: undefined },
])('reads “$shown” as “$text”', ({ shown, text, values }) => {
  const found = readValues([shown], { placeholders: [COUNT, NAME], text });

  expect(found && [...found.values()]).toStrictEqual(values);
});

// A page can send any text, and the board reads it while it draws.
it('answers at once for a long text with many variables that does not fit', () => {
  const placeholders = Array.from({ length: VARIABLE_COUNT }, (_placeholder, index) => ({
    isTag: false,
    text: `{part${index}}`,
  }));

  const text = `${placeholders.map((placeholder) => placeholder.text).join(' ')}.`;

  expect(readValues([' '.repeat(LONG_TEXT_LENGTH)], { placeholders, text })).toBeUndefined();
});

it.each(['catalogs', 'messages', 'texts'])(
  'has no entry in the %s for the name of a member that every object has',
  (level) => {
    const catalogs = CATALOGS.parse({
      'apps/web': { files: {}, messages: { invite: { places: 1, texts: {} } }, reserved: [] },
    });

    const messages = catalogs['apps/web']?.messages;

    const records = new Map<string, object | undefined>([
      ['catalogs', catalogs],
      ['messages', messages],
      ['texts', messages?.['invite']?.texts],
    ]);

    expect(records.get(level)).toBeDefined();
    expect(records.get(level)).not.toHaveProperty('constructor');
  },
);
