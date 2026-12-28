import type { Locator } from 'vitest/browser';

import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';

import { CursorMark } from '#src/cursor-mark.tsx';
import { openLayer } from '#src/layers.ts';
import { dropNewPin } from '#src/open-comment.ts';
import { closeDialog, showDialog } from '#src/open-dialog.ts';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderBoard } from './render-board.tsx';

const DRAFT = 'Too dark';

const FIELD = page.getByRole('textbox', { includeHidden: true, name: 'Add a comment' });
const SEARCH = page.getByRole('dialog', { name: 'Search flows, pages and states' });
const SETTINGS = page.getByRole('dialog', { name: 'Settings' });

// Whether a press at the middle of the element would hit it.
function isOnTop(locator: Locator): boolean {
  const { height, left, top, width } = locator.element().getBoundingClientRect();

  return locator.element().contains(document.elementFromPoint(left + width / 2, top + height / 2));
}

function findField(): HTMLTextAreaElement {
  const field = FIELD.element();

  if (!(field instanceof HTMLTextAreaElement)) {
    throw new TypeError('The board shows no field for a comment.');
  }

  return field;
}

function findLiveNotes(): HTMLElement {
  const layer = document.querySelector<HTMLElement>('[data-layer=live-notes]');

  if (layer === null) {
    throw new Error('The board shows no live notes.');
  }

  return layer;
}

function findPart(root: ParentNode, selector: string): HTMLElement {
  const part = root.querySelector<HTMLElement>(selector);

  if (part === null) {
    throw new Error(`The board shows no ${selector}.`);
  }

  return part;
}

async function placePin(): Promise<void> {
  await userEvent.keyboard('c');
  await page.getByRole('button', { name: 'Comment on Full' }).click();
  await FIELD.fill(DRAFT);
}

async function openSettings(): Promise<void> {
  showDialog('settings');
  await expect.element(SETTINGS).toBeVisible();
}

beforeEach(async () => {
  await renderBoard(WIDE_WINDOW_PX, { openBoard: 'branch:main' });
  await placePin();
});

afterEach(() => {
  closeDialog();
  dropNewPin();
});

it('shows a hint on one line', async () => {
  const hint = page.getByText(/^Hand: move the canvas/u);

  await page.getByRole('button', { name: 'Hand' }).hover();
  await expect.element(hint).toBeVisible();

  const [label] = hint.element().childNodes;
  const words = document.createRange();

  words.selectNodeContents(label ?? hint.element());

  expect(words.getClientRects()).toHaveLength(1);
});

it('shows a dialog over the open comment', async () => {
  expect(isOnTop(FIELD)).toBe(true);

  await openSettings();

  await expect.poll(() => isOnTop(FIELD)).toBe(false);

  expect(isOnTop(SETTINGS)).toBe(true);
});

it('keeps the focus and the keys from the comment under a dialog', async () => {
  await openSettings();
  await expect.element(SETTINGS.getByRole('tab', { selected: true })).toHaveFocus();

  FIELD.element().focus();

  expect(document.activeElement).not.toBe(FIELD.element());

  await userEvent.keyboard('x');
  await expect.element(FIELD).toHaveValue(DRAFT);
});

it('closes only the dialog with Escape, and gives the comment back', async () => {
  await openSettings();
  await userEvent.keyboard('{Escape}');

  await expect.element(SETTINGS).not.toBeInTheDocument();
  await expect.element(FIELD).toHaveFocus();

  expect(isOnTop(FIELD)).toBe(true);

  await userEvent.keyboard('!');
  await expect.element(FIELD).toHaveValue(`${DRAFT}!`);
});

it('keeps the comment open while a person presses the dialog and the board beside it', async () => {
  await openSettings();
  await SETTINGS.getByRole('tab', { name: 'Shortcuts' }).click();
  await expect.element(SETTINGS.getByText('Move the canvas', { exact: true })).toBeVisible();

  await userEvent.click(document.body, { position: { x: 5, y: 5 } });

  await expect.element(SETTINGS).not.toBeInTheDocument();

  expect(isOnTop(FIELD)).toBe(true);
  await expect.element(FIELD).toHaveValue(DRAFT);
});

it('keeps the caret in the comment when a layer opens under it', async () => {
  await expect.element(FIELD).toHaveFocus();
  findField().setSelectionRange(0, 0);
  openLayer(findLiveNotes());

  await expect.element(FIELD).toHaveFocus();

  await userEvent.keyboard('Much ');
  await expect.element(FIELD).toHaveValue(`Much ${DRAFT}`);
});

it('closes the comment with a press on the board', async () => {
  await userEvent.click(page.getByRole('heading', { name: 'Full' }));

  await expect.element(FIELD).not.toBeInTheDocument();
});

it('shows the search over the open comment', async () => {
  showDialog('search');

  await expect.element(SEARCH).toBeVisible();
  await expect.poll(() => isOnTop(FIELD)).toBe(false);

  await userEvent.keyboard('{Escape}');
  await expect.element(FIELD).toBeVisible();
});

it('shows the cursor of another person over the card under the pointer', async () => {
  const card = findPart(document, '.react-flow__node');
  const { e: x, f: y } = new DOMMatrix(getComputedStyle(card).transform);
  const middle = { x: x + card.offsetWidth / 2, y: y + card.offsetHeight / 2 };

  dropNewPin();
  await expect.element(FIELD).not.toBeInTheDocument();

  const layer = document.createElement('div');

  findPart(document, '.react-flow__viewport-portal').append(layer);
  await render(<CursorMark color="blue" name="Mina" point={middle} />, { container: layer });

  const cursor = page.getByText('Mina');

  await page.getByRole('heading', { name: 'Full' }).hover();

  expect(card.matches(':hover')).toBe(true);

  // A cursor takes no press, so the browser would not find it at its point.
  cursor.element().style.pointerEvents = 'auto';

  expect(isOnTop(cursor)).toBe(true);
});
