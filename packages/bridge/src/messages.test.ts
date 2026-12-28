// @vitest-environment node

import { expect, it } from 'vitest';

import { PAGE_MESSAGE } from './messages.ts';

// A board shows versions that somebody published before the page told more than its error.
it('reads the end of a load from a page of an older build', () => {
  expect(PAGE_MESSAGE.safeParse({ error: null, type: 'load-end' }).data).toStrictEqual({
    error: null,
    canTakePicture: false,
    hasMarks: false,
    pressError: null,
    type: 'load-end',
  });
});
