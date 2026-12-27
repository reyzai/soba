import { afterEach, beforeEach, expect, it } from 'vitest';

import { markMessage } from './mark-message.ts';
import { MarkedTexts } from './marked-texts.ts';
import { PageTexts } from './page-texts.ts';

const POINT = { x: 50, y: 120 };
const TEXT_BOX = { height: 20, width: 60, x: 20, y: 110 };

const invite = markMessage(() => 'Invite', { catalog: 'apps/web', key: 'invite' });
const close = markMessage(() => 'Close', { catalog: 'apps/web', key: 'close' });

const sentTo = markMessage(
  Object.assign(() => 'Sent to ada@example.com.', {
    parts: () => [
      { type: 'text', value: 'Sent to ' },
      { type: 'markup-start' },
      { type: 'text', value: 'ada@example.com' },
      { type: 'markup-end' },
      { type: 'text', value: '.' },
    ],
  }),
  { catalog: 'apps/web', key: 'sentTo' },
);

// The address starts on the first line, and the text ends on the second one.
const BOXES = new Map([
  ['Sent to ', TEXT_BOX],
  ['ada@example.com', { height: 20, width: 100, x: 80, y: 110 }],
  ['.', { height: 20, width: 4, x: 10, y: 130 }],
]);

const ELEMENT_BOX = { height: 40, width: 100, x: 0, y: 100 };

const INVITE = { box: TEXT_BOX, catalog: 'apps/web', key: 'invite', segments: ['Invite'] };

let marked: MarkedTexts;
let texts: PageTexts;
let topElement: Element | null = null;

function toRect({ height, width, x, y }: typeof TEXT_BOX): DOMRect {
  return new DOMRect(x, y, width, height);
}

// Happy-dom lays nothing out, so the test says where an element and a text stand.
Object.assign(document, { elementFromPoint: () => topElement });

Object.assign(Range.prototype, {
  getClientRects(this: Range): DOMRect[] {
    return [toRect(BOXES.get(this.toString()) ?? TEXT_BOX)];
  },
});

function showPage(html: string, selector: string): void {
  document.body.innerHTML = html;
  topElement = document.querySelector(selector);

  if (topElement !== null) {
    Object.assign(topElement, { getBoundingClientRect: () => toRect(ELEMENT_BOX) });
  }
}

beforeEach(() => {
  marked = new MarkedTexts();
  texts = new PageTexts(marked);
});

afterEach(() => {
  marked.stop();
  document.body.replaceChildren();
});

it('finds the message of the text at a point', () => {
  showPage(`<p>${invite()}</p>`, 'p');
  marked.watch(document);

  expect(texts.findText(POINT)).toStrictEqual(INVITE);
});

it('finds the text of a button in its padding', () => {
  showPage(`<button><svg></svg><span>${invite()}</span></button>`, 'button');
  marked.watch(document);

  expect(texts.findText(POINT)).toStrictEqual(INVITE);
});

it('finds the label of a button that shows only an icon', () => {
  showPage(`<button aria-label="${close()}"><svg><path></path></svg></button>`, 'button');
  marked.watch(document);
  topElement = document.querySelector('path');

  expect(texts.findText(POINT)).toStrictEqual({
    box: ELEMENT_BOX,
    catalog: 'apps/web',
    key: 'close',
    segments: ['Close'],
  });
});

it('finds nothing in the name of a person, and in a part of the page with several texts', () => {
  showPage(`<main><p>Ada</p><p>${invite()}</p><p>${close()}</p></main>`, 'p');
  marked.watch(document);

  expect(texts.findText(POINT)).toBeNull();

  topElement = document.querySelector('main');

  expect(texts.findText(POINT)).toBeNull();
});

it('gives one box to all parts of a message with a tag', () => {
  const [before, , address, , after] = (sentTo.parts?.() ?? []).map(({ value }) => value);

  showPage(
    `<main><p>${before}<strong>${address}</strong>${after}</p><p>${invite()}</p></main>`,
    'strong',
  );

  marked.watch(document);

  expect(texts.findText({ x: 90, y: 120 })).toStrictEqual({
    box: { height: 40, width: 170, x: 10, y: 110 },
    catalog: 'apps/web',
    key: 'sentTo',
    segments: ['Sent to ', 'ada@example.com', '.'],
  });
});

it('gives the words of the message, also while the page shows a new text', () => {
  showPage(`<p>${invite()}</p>`, 'p');
  marked.watch(document);

  marked.showEdits([
    {
      catalog: 'apps/web',
      key: 'invite',
      texts: [{ from: 'Invite', placeholders: [], to: 'Ask' }],
    },
  ]);

  expect(texts.findText(POINT)?.segments).toStrictEqual(['Invite']);
});
