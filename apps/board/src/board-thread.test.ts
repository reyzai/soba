import { expect, it } from 'vitest';

import type { Thread } from '#server/thread.ts';

import { toBoardThread, toLastPosition, writeThreadAnchor } from './board-thread.ts';

const PAGE = { height: 800, width: 1000 };
const POINT = { x: 250, y: 200 };

const THREAD: Thread = {
  anchor: null,
  comments: [],
  id: 1,
  place: '',
  point: POINT,
  status: 'open',
};

const TOO_LONG = 2000;

it('keeps the element of a comment, and the size of its page', () => {
  const element = {
    offset: { x: 0, y: 1 },
    row: null,
    selector: '[data-slot="card"]',
    tag: 'div',
  };

  const anchor = writeThreadAnchor(element, PAGE);

  expect(toBoardThread({ ...THREAD, anchor }).anchor).toStrictEqual({ element, page: PAGE });
});

it('goes without an element whose selector is too long for the server', () => {
  const element = {
    offset: { x: 0, y: 0 },
    row: null,
    selector: 'a'.repeat(TOO_LONG),
    tag: 'div',
  };

  const anchor = writeThreadAnchor(element, PAGE);

  expect(toBoardThread({ ...THREAD, anchor }).anchor).toStrictEqual({ element: null, page: PAGE });
});

it('finds the place of a comment whose view is no more on the board', () => {
  const view = { locale: 'en', theme: 'light', viewport: 'watch' };
  const place = JSON.stringify({ screen: 'Settings', state: 'Loading', view });

  expect(toBoardThread({ ...THREAD, place }).place).toStrictEqual({
    screen: 'Settings',
    state: 'Loading',
    view: null,
  });
});

it('puts a pin without its element at the same part of a page of another size', () => {
  expect(toLastPosition(POINT, PAGE)).toStrictEqual({
    left: 'clamp(0%, 25%, 100%)',
    top: 'clamp(0%, 25%, 100%)',
  });
});
