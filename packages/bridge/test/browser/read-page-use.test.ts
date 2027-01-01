import { afterEach, describe, expect, it } from 'vitest';

import type { PageUse } from '#src/page-use.ts';

import { PAGE_USE } from '#src/page-use.ts';
import { readPageUse } from '#src/read-page-use.ts';

const PRINT = /^[\da-f]{64}$/u;
const CARD = '<style>.card { color: red; }</style><p class="card">Cart</p>';

// More than a page of a big product has.
const MANY_ROWS = 1000;
const LONGEST_READ_MS = 1500;

async function readUse(html: string): Promise<PageUse> {
  document.body.innerHTML = html;

  return readPageUse(true);
}

async function readPrint(html: string): Promise<string | null> {
  const { print } = await readUse(html);

  return print;
}

afterEach(() => {
  document.body.innerHTML = '';
  globalThis.sobaRuns = undefined;
});

it('tells which functions ran, and the classes of the page', async () => {
  globalThis.sobaRuns = new Set(['abcdefgh']);

  const use = await readUse(CARD);

  expect(PAGE_USE.parse(use)).toStrictEqual(use);
  expect(use).toMatchObject({ functions: ['abcdefgh'] });
  expect(use.classes).toContain('card');
});

it('gives no print for a page that no longer shows its story', async () => {
  document.body.innerHTML = CARD;

  expect(await readPageUse(false)).toMatchObject({ print: null });
});

describe('The print of a page', () => {
  it('is the same for two pages that look the same', async () => {
    const print = await readPrint(CARD);

    expect(print).toMatch(PRINT);
    expect(await readPrint(CARD)).toBe(print);
    // Another name of the same style.
    expect(await readPrint(CARD.replaceAll('card', 'box'))).toBe(print);
  });

  it.each([
    ['text', CARD.replace('Cart', 'Card')],
    ['colour', CARD.replace('red', 'blue')],
    ['size', CARD.replace('red;', 'red; padding: 4px;')],
    [
      'drawing before an element',
      CARD.replace('</style>', '.card::before { content: "x"; }</style>'),
    ],
    ['picture', `${CARD}<img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">`],
  ])('changes with the %s', async (_part, html) => {
    expect(await readPrint(html)).not.toBe(await readPrint(CARD));
  });

  it.each([
    ['a frame', '<iframe></iframe>'],
    ['a custom element', '<my-chart></my-chart>'],
    ['an empty canvas', '<canvas width="0"></canvas>'],
  ])('is null for a page with %s, which nobody can read', async (_part, html) => {
    expect(await readPrint(html)).toBeNull();
  });

  it('comes soon, also for a big page', async () => {
    const row = '<div class="card"><span>Name</span><b>Price</b></div>';
    const start = performance.now();

    await readPrint(row.repeat(MANY_ROWS));

    const readMs = performance.now() - start;

    expect(readMs).toBeLessThan(LONGEST_READ_MS);
  });
});
