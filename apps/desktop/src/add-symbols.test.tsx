import { expect, it } from 'vitest';

import { addSymbols } from '#scripts/add-symbols';

const MOST_NAMES = 500;
const NAMES = Array.from({ length: 5000 }, (_name, index) => `symbol.${String(index)}`);

it('draws each symbol once, and no more than a board can need', () => {
  const drawn: string[] = [];

  addSymbols(':root{}', (name) => {
    drawn.push(name);
  });

  for (const detail of [['house'], ['house', 'gear'], NAMES, NAMES.toReversed()]) {
    globalThis.dispatchEvent(new CustomEvent('add-symbols', { detail }));
  }

  expect(drawn.slice(0, 2)).toStrictEqual(['house', 'gear']);
  expect(drawn).toHaveLength(MOST_NAMES);
});
