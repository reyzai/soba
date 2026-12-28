import { afterEach, beforeEach, expect, it } from 'vitest';

import type { Anchor, AnchorPoint } from './messages.ts';

import { findAnchor, PageAnchors } from './page-anchors.ts';

const NAME = '1';
const POINT = { x: 50, y: 120 };
const BOX = { height: 40, top: 100, width: 100 };
const SCROLL = 40;

let anchors: PageAnchors;
let topElement: Element | null = null;
let sent: AnchorPoint['at'][] = [];

function findBySelector(selector: string): Element {
  const element = document.querySelector(selector);

  if (element === null) {
    throw new Error(`The page has no ${selector}.`);
  }

  return element;
}

// Happy-dom lays nothing out and has no fonts, so the test says where an element stands, and when a font
// is there.
Object.assign(document, { elementFromPoint: () => topElement, fonts: new EventTarget() });

function placeElement(selector: string, { height, top, width } = BOX): void {
  topElement = findBySelector(selector);

  Object.assign(topElement, { getBoundingClientRect: () => new DOMRect(0, top, width, height) });
}

function showPage(html: string, lang = 'en'): void {
  document.documentElement.lang = lang;
  document.body.innerHTML = html;
}

function readAnchor(): Anchor {
  const anchor = findAnchor(POINT);

  if (anchor === null) {
    throw new Error('The point has no anchor.');
  }

  return anchor;
}

async function waitForFrame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<number>();

  // The observer hears a change before the frame starts.
  await Promise.resolve();

  requestAnimationFrame(resolve);
  await promise;
}

function toList(...names: readonly string[]): string {
  return `<ul>${names.map((name) => `<li><button>Open</button>${name}</li>`).join('')}</ul>`;
}

beforeEach(() => {
  sent = [];

  anchors = new PageAnchors((points) => {
    sent.push(...points.map(({ at }) => at));
  });
});

afterEach(() => {
  anchors.watch([]);
  showPage('');
});

it('tells where an element is, and tells it again after a scroll', async () => {
  showPage('<main><button>Save</button></main>');
  placeElement('button');
  anchors.watch([{ ...readAnchor(), name: NAME }]);

  expect(sent).toStrictEqual([{ isSeen: true, point: POINT }]);

  placeElement('button', { ...BOX, top: BOX.top - SCROLL });
  globalThis.dispatchEvent(new Event('scroll'));
  await waitForFrame();

  expect(sent.at(-1)).toStrictEqual({ isSeen: true, point: { x: POINT.x, y: POINT.y - SCROLL } });
});

it.each([
  { cause: 'an image', readTarget: (): EventTarget => findBySelector('img'), type: 'load' },
  { cause: 'a web font', readTarget: (): EventTarget => document.fonts, type: 'loadingdone' },
])('tells it again when $cause comes late', async ({ readTarget, type }) => {
  showPage('<main><img><button>Save</button></main>');
  placeElement('button');
  anchors.watch([{ ...readAnchor(), name: NAME }]);
  placeElement('button', { ...BOX, top: BOX.top + SCROLL });
  readTarget().dispatchEvent(new Event(type));
  await waitForFrame();

  expect(sent.at(-1)).toStrictEqual({ isSeen: true, point: { x: POINT.x, y: POINT.y + SCROLL } });
});

it('finds the elements of other anchors once, for a picture', () => {
  showPage('<main><button>Save</button></main>');
  placeElement('button');

  const anchor = readAnchor();

  const points = anchors.findPoints([
    { ...anchor, name: NAME },
    { ...anchor, name: 'gone', selector: 'aside' },
  ]);

  expect(points).toStrictEqual([
    { at: { isSeen: true, point: POINT }, name: NAME },
    { at: null, name: 'gone' },
  ]);

  expect(sent).toStrictEqual([]);
});

it('sends nothing after a change that moves no element', async () => {
  showPage('<main><button>Save</button><p>Old</p></main>');
  placeElement('button');
  anchors.watch([{ ...readAnchor(), name: NAME }]);
  findBySelector('p').textContent = 'New';
  await waitForFrame();

  expect(sent).toHaveLength(1);
});

it('tells that an element is gone after the page drops it', async () => {
  showPage('<main><button>Save</button></main>');
  placeElement('button');
  anchors.watch([{ ...readAnchor(), name: NAME }]);
  findBySelector('button').remove();
  await waitForFrame();

  expect(sent.at(-1)).toBeNull();
});

it('tells that nobody sees an element under a dialog', () => {
  showPage('<main><button>Save</button></main><dialog open></dialog>');
  placeElement('button');

  const anchor = readAnchor();

  topElement = findBySelector('dialog');
  anchors.watch([{ ...anchor, name: NAME }]);

  expect(sent).toStrictEqual([{ isSeen: false, point: POINT }]);
});

it('finds no element once the next row stands in the place of the deleted one', () => {
  showPage(toList('Ada', 'Bora', 'Cem'));
  placeElement('li:nth-child(2) button');

  const anchor = readAnchor();

  showPage(toList('Ada', 'Cem', 'Dan'));
  placeElement('li:nth-child(2) button');
  anchors.watch([{ ...anchor, name: NAME }]);

  expect(sent).toStrictEqual([null]);
});

it('finds a row again in a page with another language', () => {
  showPage(toList('Active', 'Invited', 'Removed'));
  placeElement('li:nth-child(2) button');

  const anchor = readAnchor();

  showPage(toList('Etkin', 'Davetli', 'Çıkarıldı'), 'tr');
  placeElement('li:nth-child(2) button');
  anchors.watch([{ ...anchor, name: NAME }]);

  expect(sent).toStrictEqual([{ isSeen: true, point: POINT }]);
});

it('finds no element once another kind of element has its selector', () => {
  showPage('<main><button data-slot="card">Save</button></main>');
  placeElement('button');

  const anchor = readAnchor();

  showPage('<main><img data-slot="card"></main>');
  placeElement('img');
  anchors.watch([{ ...anchor, name: NAME }]);

  expect(sent).toStrictEqual([null]);
});

it('goes without an anchor for a point on the page itself', () => {
  topElement = document.body;

  expect(findAnchor(POINT)).toBeNull();
});
