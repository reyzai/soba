import { afterEach, expect, it } from 'vitest';

import { onPersonInput } from './person-input.ts';

let count = 0;

onPersonInput(() => {
  count += 1;
});

afterEach(() => {
  count = 0;
});

it.each(['a', 'Escape', 'ArrowDown'])('hears the key %s', (key) => {
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { key }));

  expect(count).toBe(1);
});

it('leaves out a modifier key alone', () => {
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));

  expect(count).toBe(0);
});
