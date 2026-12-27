import { expect, it } from 'vitest';

import { findBoardOrigin, toPagesOrigin } from './origins.ts';

it.each(['http://localhost:6013', 'https://design.example.com'])(
  'gives the pages of %s an origin that leads back to it',
  (boardOrigin) => {
    const pagesOrigin = toPagesOrigin(boardOrigin);

    expect(pagesOrigin).not.toBe(boardOrigin);
    expect(findBoardOrigin(pagesOrigin)).toBe(boardOrigin);
  },
);

it('finds no board for a Storybook that runs on its own', () => {
  expect(findBoardOrigin('http://localhost:6010')).toBeUndefined();
});
