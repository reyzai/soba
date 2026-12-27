import { afterEach, expect, it } from 'vitest';

import type { PageMessage, PageMode } from './messages.ts';

import { sendCanvasInput } from './send-canvas-input.ts';

const messages: PageMessage[] = [];

let hasComments = true;
let mode: PageMode = 'interact';

sendCanvasInput({
  readKeyOptions: () => ({ hasComments, mode }),
  sendMessage: (message) => {
    messages.push(message);
  },
});

function press(key: string, options: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key,
    view: globalThis.window,
    ...options,
  });

  (document.activeElement ?? document.body).dispatchEvent(event);

  return event;
}

afterEach(() => {
  document.body.replaceChildren();
  messages.length = 0;
  hasComments = true;
  mode = 'interact';
});

it('sends a key of the canvas to the board and keeps it from the page', () => {
  expect(press('h').defaultPrevented).toBe(true);
  expect(messages).toStrictEqual([{ action: 'hand', type: 'action' }]);
});

it('leaves the keys to the page while the person types', () => {
  const field = document.createElement('input');

  document.body.append(field);
  field.focus();

  expect(press('h').defaultPrevented).toBe(false);
  expect(messages).toStrictEqual([]);
});

it('gives the page every key but C, F, Escape and the arrow keys in full screen', () => {
  mode = 'full-screen';

  press('h');
  press(' ', { code: 'Space' });
  press('c');
  press('f');
  press('Escape');

  expect(messages).toStrictEqual([
    { action: 'comment', type: 'action' },
    { action: 'full-screen', type: 'action' },
    { action: 'leave', type: 'action' },
  ]);
});

it('changes the state with the arrow keys only in full screen', () => {
  expect(press('ArrowRight').defaultPrevented).toBe(false);

  mode = 'full-screen';

  press('ArrowRight');
  press('ArrowLeft');

  expect(messages).toStrictEqual([
    { action: 'next-state', type: 'action' },
    { action: 'previous-state', type: 'action' },
  ]);
});

it('leaves an arrow key to a part of the page that uses it', () => {
  const tab = document.createElement('button');

  tab.addEventListener('keydown', (event) => {
    event.preventDefault();
  });

  document.body.append(tab);
  tab.focus();
  mode = 'full-screen';

  press('ArrowRight');

  expect(messages).toStrictEqual([]);
});

it('stays in full screen when Escape closes a menu of the page', () => {
  const menu = document.createElement('div');
  const item = document.createElement('button');

  menu.addEventListener('keydown', (event) => {
    event.stopPropagation();
    menu.remove();
  });

  menu.append(item);
  document.body.append(menu);
  item.focus();
  mode = 'full-screen';

  press('Escape');

  expect(messages).toStrictEqual([]);

  press('Escape');

  expect(messages).toStrictEqual([{ action: 'leave', type: 'action' }]);
});

it('leaves Shift with an arrow key to the page, which selects text with it', () => {
  mode = 'full-screen';

  expect(press('ArrowRight', { shiftKey: true }).defaultPrevented).toBe(false);
  expect(messages).toStrictEqual([]);
});

it('leaves the arrow keys to a part of the page that scrolls sideways', () => {
  const table = document.createElement('div');
  const row = document.createElement('button');

  table.style.overflowX = 'auto';
  Object.defineProperties(table, { clientWidth: { value: 300 }, scrollWidth: { value: 900 } });
  table.append(row);
  document.body.append(table);
  row.focus();
  mode = 'full-screen';

  expect(press('ArrowRight').defaultPrevented).toBe(false);
  expect(messages).toStrictEqual([]);
});

it('leaves C to the page on a board without comments', () => {
  hasComments = false;

  expect(press('c').defaultPrevented).toBe(false);
  expect(messages).toStrictEqual([]);
});

it('leaves the Comment mode with Escape', () => {
  mode = 'comment';

  press('Escape');

  expect(messages).toStrictEqual([{ action: 'leave', type: 'action' }]);
});

it('runs a held key once, and only the zoom goes on', () => {
  press('f', { repeat: true });
  press('+', { repeat: true });

  expect(messages).toStrictEqual([{ action: 'zoom-in', type: 'action' }]);
});

it('opens the search of the board when the page has none', () => {
  press('k', { ctrlKey: true });

  expect(messages).toStrictEqual([{ action: 'search', type: 'action' }]);
});

it('leaves the search key to a page that has a search of its own', () => {
  const untilEnd = new AbortController();

  document.addEventListener(
    'keydown',
    (event) => {
      event.preventDefault();
    },
    { signal: untilEnd.signal },
  );

  press('k', { ctrlKey: true });
  untilEnd.abort();

  expect(messages).toStrictEqual([]);
});
