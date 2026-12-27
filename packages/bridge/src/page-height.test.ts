import { beforeEach, expect, it } from 'vitest';

import type { PageHeight } from './messages.ts';

import { PageHeightWatch } from './page-height.ts';

const WINDOW = { height: innerHeight, width: innerWidth };
const LIST_HEIGHT = 600;
const SMALL_LIST_HEIGHT = 200;
const LONG = 2000;
const LONGER = 2600;

interface Box {
  readonly contentHeight: number;
  readonly height: number;
}

let columns: readonly string[] = [];

// Happy-dom lays nothing out, so the test says how high each part and its content are.
// The columns of the page have the same width.
Object.assign(document, {
  elementFromPoint: (x: number): Element | null =>
    document.querySelector(columns[Math.floor((x * columns.length) / WINDOW.width)] ?? 'html'),
});

function setSize(element: Element, { contentHeight, height }: Box): void {
  Object.defineProperties(element, {
    clientHeight: { configurable: true, value: height },
    scrollHeight: { configurable: true, value: contentHeight },
  });
}

function findBySelector(selector: string): Element {
  const element = document.querySelector(selector);

  if (element === null) {
    throw new Error(`The page has no ${selector}.`);
  }

  return element;
}

async function waitForFrame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<number>();

  // The observer hears a change before the frame starts.
  await Promise.resolve();

  requestAnimationFrame(resolve);
  await promise;
}

// A watch goes on for the life of its page, so each test reads what its own one sends.
function watchPage(): readonly PageHeight[] {
  const sent: PageHeight[] = [];

  new PageHeightWatch((height) => {
    sent.push(height);
  }).start();

  return sent;
}

beforeEach(() => {
  columns = ['li'];
  setSize(document.documentElement, { contentHeight: WINDOW.height, height: WINDOW.height });
  document.body.innerHTML = '<main><ul style="overflow-y: auto"><li>Row</li></ul></main>';
});

it('tells how much of a long document is out of view', () => {
  setSize(document.documentElement, { contentHeight: LONG, height: WINDOW.height });

  const sent = watchPage();

  expect(sent).toStrictEqual([{ hiddenHeight: LONG - WINDOW.height, page: WINDOW }]);
});

it('tells how much of the scrolled part in a fixed frame is out of view', () => {
  setSize(findBySelector('ul'), { contentHeight: LONG, height: LIST_HEIGHT });

  const sent = watchPage();

  expect(sent).toStrictEqual([{ hiddenHeight: LONG - LIST_HEIGHT, page: WINDOW }]);
});

it('takes the longer one of two parts side by side', () => {
  document.body.innerHTML =
    '<nav style="overflow-y: auto"></nav><ul style="overflow-y: auto"></ul>';

  setSize(findBySelector('nav'), { contentHeight: LONG, height: LIST_HEIGHT });
  setSize(findBySelector('ul'), { contentHeight: LONGER, height: LIST_HEIGHT });
  columns = ['nav', 'ul'];

  const sent = watchPage();

  expect(sent).toStrictEqual([{ hiddenHeight: LONGER - LIST_HEIGHT, page: WINDOW }]);
});

it('leaves out a list with a small height of its own, and a part that does not scroll', () => {
  setSize(findBySelector('ul'), { contentHeight: LONG, height: SMALL_LIST_HEIGHT });
  setSize(findBySelector('main'), { contentHeight: LONG, height: LIST_HEIGHT });

  const sent = watchPage();

  expect(sent).toStrictEqual([{ hiddenHeight: 0, page: WINDOW }]);
});

it('tells a new height once, and says nothing while the page rests', async () => {
  const list = findBySelector('ul');

  setSize(list, { contentHeight: LONG, height: LIST_HEIGHT });

  const sent = watchPage();

  globalThis.dispatchEvent(new Event('resize'));
  await waitForFrame();

  expect(sent).toHaveLength(1);

  setSize(list, { contentHeight: LONGER, height: LIST_HEIGHT });
  globalThis.dispatchEvent(new Event('resize'));
  globalThis.dispatchEvent(new Event('resize'));
  await waitForFrame();

  expect(sent.slice(1)).toStrictEqual([{ hiddenHeight: LONGER - LIST_HEIGHT, page: WINDOW }]);
});

it('finds a scrolled part that comes with the data of the page', async () => {
  document.body.innerHTML = '<main></main>';
  columns = ['ul'];

  const sent = watchPage();

  const list = document.createElement('ul');

  list.style.overflowY = 'auto';
  setSize(list, { contentHeight: LONG, height: LIST_HEIGHT });
  findBySelector('main').append(list);
  await waitForFrame();

  expect(sent.at(-1)).toStrictEqual({ hiddenHeight: LONG - LIST_HEIGHT, page: WINDOW });
});
